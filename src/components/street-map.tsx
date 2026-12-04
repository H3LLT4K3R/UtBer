import React from "react";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { createStreetMapHtml, StreetMapData } from "./street-map-source";

export function StreetMap({ data, onDestination, onSelectUnit }: {
  data: StreetMapData;
  onDestination: (point: { latitude: number; longitude: number }) => void;
  onSelectUnit: (id: string, point: { latitude: number; longitude: number }) => void;
}) {
  const webRef = React.useRef<WebView>(null);
  const initialHtml = React.useRef(createStreetMapHtml(data));
  const dataRef = React.useRef(data);
  const onDestinationRef = React.useRef(onDestination);
  const onSelectUnitRef = React.useRef(onSelectUnit);

  React.useEffect(() => { dataRef.current = data; }, [data]);
  React.useEffect(() => { onDestinationRef.current = onDestination; }, [onDestination]);
  React.useEffect(() => { onSelectUnitRef.current = onSelectUnit; }, [onSelectUnit]);
  React.useEffect(() => {
    webRef.current?.injectJavaScript(`window.utberUpdate&&window.utberUpdate(${JSON.stringify(data).replace(/</g, "\\u003c")});true;`);
  }, [data]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type === "destination") onDestinationRef.current({ latitude: message.latitude, longitude: message.longitude });
      if (message.type === "unit") onSelectUnitRef.current(message.id, { latitude: message.latitude, longitude: message.longitude });
    } catch { /* Ignore map messages that are not JSON. */ }
  };

  return <WebView
    ref={webRef}
    source={{ html: initialHtml.current, baseUrl: "https://www.openstreetmap.org/" }}
    originWhitelist={["*"]}
    javaScriptEnabled
    domStorageEnabled
    onMessage={handleMessage}
    onLoadEnd={() => webRef.current?.injectJavaScript(`window.utberUpdate&&window.utberUpdate(${JSON.stringify(dataRef.current).replace(/</g, "\\u003c")});true;`)}
    setSupportMultipleWindows={false}
    allowsInlineMediaPlayback
    style={{ flex: 1, backgroundColor: "#F2F7F5" }}
  />;
}
