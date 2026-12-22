import { useEffect, useState } from "react";
import { loadNetPrefs, saveNetPrefs } from "@/game/settings";
import { t } from "@/i18n";
import { DEFAULT_PORT } from "@/net/protocol";
import { Button, Panel, Segmented, TextField } from "./ui";

export interface ConnectRequest {
  role: "host" | "client";
  address: string;
  port: number;
  name: string;
}

const validPort = (p: string) => {
  const n = Number(p);
  return Number.isInteger(n) && n > 0 && n < 65536 ? n : null;
};

export function LanPanel({ onConnect, busy, error }: { onConnect: (r: ConnectRequest) => void; busy: boolean; error: string | null }) {
  const [prefs] = useState(loadNetPrefs);
  const servedHttp = window.location.protocol === "http:";
  const [tab, setTab] = useState<"join" | "host">("join");
  const [name, setName] = useState(prefs.name);
  const [address, setAddress] = useState(prefs.address);
  const [port, setPort] = useState(String(prefs.port || DEFAULT_PORT));
  const [bindIp, setBindIp] = useState(prefs.bindIp);
  const [fromServer, setFromServer] = useState(false);

  // when the page itself came from a Breachpoint server, fill in its address
  useEffect(() => {
    if (!servedHttp) return;
    fetch("/info", { cache: "no-store" })
      .then((r) => r.json())
      .then((info: { name?: string }) => {
        if (info?.name !== "breachpoint") return;
        setFromServer(true);
        setAddress(window.location.hostname);
        setPort(window.location.port || "80");
      })
      .catch(() => {});
  }, [servedHttp]);

  const portNumber = validPort(port);
  const hostAddress = fromServer ? window.location.hostname : bindIp.trim() && bindIp.trim() !== "0.0.0.0" ? bindIp.trim() : "localhost";

  const connect = (role: "host" | "client") => {
    if (!portNumber) return;
    const target = role === "host" ? hostAddress : address.trim();
    if (!target) return;
    saveNetPrefs({ name: name.trim(), address: address.trim(), port: portNumber, bindIp: bindIp.trim() });
    onConnect({ role, address: target, port: portNumber, name: name.trim() });
  };

  return (
    <Panel title={t("net.title")}>
      {window.location.protocol === "https:" && <p className="mb-3 rounded bg-red-500/15 px-2 py-1.5 text-sm text-red-200">{t("net.httpsWarn")}</p>}
      <div className="grid gap-3">
        <TextField label={t("net.name")} value={name} onChange={setName} placeholder={t("name.player", { n: 1 })} maxLength={16} />
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "join" as const, label: t("net.join") },
            { value: "host" as const, label: t("net.host") },
          ]}
        />
        {tab === "join" ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              connect("client");
            }}
          >
            <div className="grid grid-cols-[1fr_7rem] gap-2">
              <TextField label={t("net.ip")} value={address} onChange={setAddress} placeholder="192.168.1.10" />
              <TextField label={t("net.port")} value={port} onChange={setPort} type="number" />
            </div>
            <p className="text-xs text-white/55">{t("net.joinHint")}</p>
            <button type="submit" className="hidden" />
            <Button variant="primary" disabled={busy || !portNumber || !address.trim()} onClick={() => connect("client")}>
              {busy ? t("net.connecting") : t("net.connect")}
            </Button>
          </form>
        ) : (
          <div className="grid gap-3">
            {!fromServer && (
              <>
                <div className="grid grid-cols-[1fr_7rem] gap-2">
                  <TextField label={t("net.bindIp")} value={bindIp} onChange={setBindIp} placeholder="0.0.0.0" />
                  <TextField label={t("net.port")} value={port} onChange={setPort} type="number" />
                </div>
                <p className="rounded bg-amber-400/10 p-3 text-sm text-amber-100">{t("net.packNote")}</p>
                <ol className="space-y-2 text-sm text-white/70">
                  <li className="flex gap-2">
                    <b className="text-amber-300">1.</b>
                    <span>{t("net.step1")}</span>
                  </li>
                  <li className="flex gap-2">
                    <b className="text-amber-300">2.</b>
                    <span>{t("net.step2")}</span>
                  </li>
                  <li className="flex gap-2">
                    <b className="text-amber-300">3.</b>
                    <span>{t("net.step3")}</span>
                  </li>
                </ol>
              </>
            )}
            <Button variant="primary" disabled={busy || !portNumber} onClick={() => connect("host")}>
              {busy ? t("net.connecting") : t("net.hostConnect")}
            </Button>
            <p className="text-center font-mono text-xs text-white/40">
              ws://{hostAddress}:{port}
            </p>
          </div>
        )}
        {error && <p className="rounded bg-red-500/15 px-2 py-1.5 text-sm text-red-200">{error}</p>}
      </div>
    </Panel>
  );
}
