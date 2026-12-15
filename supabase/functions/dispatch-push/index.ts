import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type PushJob = {
  id: string;
  booking_id: string;
  user_id: string;
  kind: "confirmed" | "cancelled" | "reminder_24h" | "reminder_1h";
  payload: { starts_at?: string };
  attempts: number;
};

type Subscription = { endpoint: string; p256dh: string; auth: string };

function safeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

function isAllowedPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && !url.username && !url.password && !url.port && (
      host === "fcm.googleapis.com" ||
      host === "web.push.apple.com" ||
      host.endsWith(".push.apple.com") ||
      host === "push.services.mozilla.com" ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".notify.windows.com")
    );
  } catch {
    return false;
  }
}

function getNotification(job: PushJob) {
  const startsAt = job.payload.starts_at ? new Date(job.payload.starts_at) : null;
  const when = startsAt && !Number.isNaN(startsAt.getTime())
    ? new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "long",
      day: "numeric",
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(startsAt)
    : "예약한 수업";
  const messages = {
    confirmed: { title: "수업 예약이 확정됐어요", body: `${when} 수업을 확인해 주세요.` },
    cancelled: { title: "수업 예약이 취소됐어요", body: `${when} 수업 예약이 취소되었습니다.` },
    reminder_24h: { title: "내일 수업이 있어요", body: `${when} 수업이 예정되어 있습니다.` },
    reminder_1h: { title: "1시간 뒤 수업이 시작돼요", body: `${when} 수업을 준비해 주세요.` },
  };
  return {
    ...messages[job.kind],
    url: "/me/reservations",
    tag: `booking-${job.booking_id}-${job.kind}`,
  };
}

function retryAt(attempts: number) {
  const delayMinutes = Math.min(60, 2 ** Math.min(attempts, 6));
  return new Date(Date.now() + delayMinutes * 60_000).toISOString();
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const cronSecret = Deno.env.get("PUSH_CRON_SECRET") ?? "";
  const receivedSecret = request.headers.get("x-cron-secret") ?? "";
  if (!cronSecret || !safeEqual(receivedSecret, cronSecret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  let secretKey: string | undefined;
  try {
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}") as Record<string, string>;
    secretKey = secretKeys.default;
  } catch {
    secretKey = undefined;
  }
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT");
  if (!supabaseUrl || !secretKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return new Response("Push dispatcher is not configured", { status: 500 });
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const { data: jobs, error: claimError } = await supabase.rpc(
    "claim_due_push_notifications",
    { p_limit: 50 },
  );
  if (claimError) {
    console.error("Could not claim push jobs", claimError.message);
    return new Response("Could not claim push jobs", { status: 500 });
  }

  let sent = 0;
  let retried = 0;
  for (const job of (jobs ?? []) as PushJob[]) {
    try {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, status")
        .eq("id", job.user_id)
        .maybeSingle();
      if (profile?.role !== "student" || profile?.status !== "active") {
        await supabase.from("push_subscriptions").delete().eq("user_id", job.user_id);
        await supabase.from("push_notification_jobs")
          .update({ cancelled_at: new Date().toISOString(), locked_until: null })
          .eq("id", job.id);
        continue;
      }

      if (job.kind === "reminder_24h" || job.kind === "reminder_1h") {
        const { data: booking } = await supabase
          .from("bookings")
          .select("status, slots!inner(starts_at)")
          .eq("id", job.booking_id)
          .maybeSingle();
        const slot = booking?.slots as unknown as { starts_at?: string } | null;
        if (
          booking?.status !== "confirmed" ||
          !slot?.starts_at ||
          new Date(slot.starts_at).getTime() <= Date.now()
        ) {
          await supabase.from("push_notification_jobs")
            .update({ cancelled_at: new Date().toISOString(), locked_until: null })
            .eq("id", job.id);
          continue;
        }
      }

      const { data: subscriptions, error: subscriptionsError } = await supabase
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("user_id", job.user_id);
      if (subscriptionsError) throw subscriptionsError;

      for (const subscription of (subscriptions ?? []) as Subscription[]) {
        if (!isAllowedPushEndpoint(subscription.endpoint)) {
          await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
          continue;
        }
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            JSON.stringify(getNotification(job)),
            { TTL: 60 * 60 * 24 },
          );
        } catch (error) {
          const statusCode = (error as { statusCode?: number }).statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
            continue;
          }
          throw error;
        }
      }

      await supabase.from("push_notification_jobs")
        .update({ sent_at: new Date().toISOString(), locked_until: null, last_error: null })
        .eq("id", job.id);
      sent += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Push delivery failed";
      await supabase.from("push_notification_jobs")
        .update({
          locked_until: null,
          next_attempt_at: retryAt(job.attempts),
          last_error: message.slice(0, 500),
        })
        .eq("id", job.id);
      retried += 1;
    }
  }

  return Response.json({ claimed: jobs?.length ?? 0, sent, retried });
});
