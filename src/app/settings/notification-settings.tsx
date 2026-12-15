"use client";

import { useEffect, useState } from "react";

type SettingsState = "checking" | "unsupported" | "disabled" | "enabled" | "denied";

function decodeApplicationServerKey(value: string) {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const raw = window.atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

export function NotificationSettings({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<SettingsState>("checking");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (active) setState("unsupported");
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (!active) return;
      if (subscription) setState("enabled");
      else if (Notification.permission === "denied") setState("denied");
      else setState("disabled");
    };
    void check().catch(() => {
      if (active) setState("unsupported");
    });
    return () => {
      active = false;
    };
  }, []);

  async function enable() {
    if (!publicKey) {
      setMessage("푸시 키 설정이 아직 완료되지 않았습니다. 운영자에게 문의해 주세요.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "disabled");
        setMessage("브라우저 알림 권한을 허용해야 푸시를 받을 수 있습니다.");
        return;
      }

      await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeApplicationServerKey(publicKey),
      });
      const response = await fetch("/api/push/subscriptions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(subscription),
      });
      if (!response.ok) {
        await subscription.unsubscribe();
        throw new Error("저장 실패");
      }
      setState("enabled");
      setMessage("이 기기에서 수업 푸시 알림을 받습니다.");
    } catch {
      setMessage("알림을 설정하지 못했습니다. 브라우저 권한과 연결을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMessage("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        const response = await fetch("/api/push/subscriptions", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        if (!response.ok) throw new Error("삭제 실패");
        await subscription.unsubscribe();
      }
      setState("disabled");
      setMessage("이 기기의 푸시 구독을 해제했습니다.");
    } catch {
      setMessage("알림을 해제하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="notification-settings">
      <p className="settings-status" role="status">
        {state === "checking" && "알림 설정을 확인하고 있습니다."}
        {state === "unsupported" && "이 브라우저에서는 웹 푸시 알림을 지원하지 않습니다."}
        {state === "enabled" && "이 기기의 알림이 켜져 있습니다."}
        {state === "disabled" && "이 기기의 알림이 꺼져 있습니다."}
        {state === "denied" && "브라우저에서 알림이 차단되어 있습니다. 브라우저 설정에서 허용해 주세요."}
      </p>
      <p className="form-hint">iPhone/iPad에서는 iOS 16.4 이상에서 홈 화면에 추가한 앱으로 알림을 켤 수 있습니다.</p>
      {state === "enabled" ? (
        <button className="secondary-button" type="button" onClick={disable} disabled={busy} aria-busy={busy}>
          {busy ? <><span className="inline-spinner is-visible" aria-hidden="true" /> 처리 중…</> : "이 기기 알림 끄기"}
        </button>
      ) : state === "disabled" || state === "denied" ? (
        <button
          className="primary-button"
          type="button"
          onClick={enable}
          disabled={busy || state === "denied" || !publicKey}
          aria-busy={busy}
        >
          {busy ? <><span className="inline-spinner is-visible" aria-hidden="true" /> 처리 중…</> : "이 기기에서 알림 켜기"}
        </button>
      ) : null}
      {!publicKey && (state === "disabled" || state === "denied") ? (
        <p className="form-hint">푸시 키 설정이 아직 완료되지 않아 알림을 켤 수 없습니다.</p>
      ) : null}
      {message ? <p className="form-hint" role="status">{message}</p> : null}
    </div>
  );
}
