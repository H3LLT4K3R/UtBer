import React from "react";
import { createStreetMapHtml, StreetMapData } from "./street-map-source";

export function StreetMap({ data, onDestination, onSelectUnit }: {
  data: StreetMapData;
  onDestination: (point: { latitude: number; longitude: number }) => void;
  onSelectUnit: (id: string, point: { latitude: number; longitude: number }) => void;
}) {
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const dataRef = React.useRef(data);
  const callbacksRef = React.useRef({ onDestination, onSelectUnit });
  dataRef.current = data;
  callbacksRef.current = { onDestination, onSelectUnit };
  const [srcDoc] = React.useState(() => createStreetMapHtml(data));

  React.useEffect(() => {
    const listener = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      const message = typeof event.data === "string" ? (() => { try { return JSON.parse(event.data); } catch { return null; } })() : event.data;
      if (message?.type === "destination") callbacksRef.current.onDestination({ latitude: message.latitude, longitude: message.longitude });
      if (message?.type === "unit") callbacksRef.current.onSelectUnit(message.id, { latitude: message.latitude, longitude: message.longitude });
    };
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, []);

  React.useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: "update", data }, "*");
  }, [data]);

  const syncMap = () => frameRef.current?.contentWindow?.postMessage({ type: "update", data: dataRef.current }, "*");

  return <iframe
    ref={frameRef}
    title="Mapa de calles de UtBer"
    srcDoc={srcDoc}
    allow="geolocation"
    onLoad={syncMap}
    style={{ width: "100%", height: "100%", border: 0, display: "block" }}
  />;
}
