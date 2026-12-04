export type MapPoint = { latitude: number; longitude: number };
export type MapVehicle = MapPoint & {
  id: string;
  label: string;
  routeNumber: string;
  color: string;
  selected?: boolean;
};
export type MapStopMarker = MapPoint & { id: string; name: string; kind: string };
export type MapTrafficMarker = MapPoint & { id: string; level: "fluido" | "lento" | "congestionado"; label: string };
export type StreetMapData = {
  center?: MapPoint;
  user?: MapPoint | null;
  destination?: MapPoint | null;
  vehicles: MapVehicle[];
  stops?: MapStopMarker[];
  traffic?: MapTrafficMarker[];
  routeGeometry?: [number, number][] | null;
  focus?: { point: MapPoint; key: string } | null;
};

export const MAP_TILES_URL =
  process.env.EXPO_PUBLIC_OSM_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function safeJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function createStreetMapHtml(data: StreetMapData, tileUrl = MAP_TILES_URL) {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<style>
html,body,#map{height:100%;width:100%;margin:0;background:#F8F7F6;font-family:Arial,sans-serif}body{overflow:hidden}.leaflet-container{background:#F8F7F6}.leaflet-control-attribution{font-size:9px!important;background:rgba(255,255,255,.92)!important;border-radius:7px 0 0 0;padding:3px 5px!important}.leaflet-control-zoom{border:0!important;box-shadow:0 3px 14px #24212420!important}.leaflet-control-zoom a{color:#242124!important;border:0!important}.leaflet-control-zoom a:first-child{border-radius:10px 10px 0 0}.leaflet-control-zoom a:last-child{border-radius:0 0 10px 10px}.ut-marker{display:flex;align-items:center;justify-content:center;box-sizing:border-box}.ut-van{height:34px;min-width:38px;padding:0 7px;background:#fff;border:2px solid #D8A6AB;border-radius:10px;box-shadow:0 3px 12px #24212428;color:#242124;gap:4px;font-size:10px;font-weight:800;white-space:nowrap}.ut-van.selected{height:39px;min-width:43px;background:#701B27;border-color:#fff;color:#fff}.ut-van svg{width:17px;height:17px;fill:none;stroke:#242124;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.ut-van.selected svg{stroke:#fff}.ut-user{width:20px;height:20px;border-radius:50%;background:#247653;border:3px solid #fff;box-shadow:0 0 0 9px #24765338}.ut-destination{width:20px;height:20px;border-radius:50% 50% 50% 0;background:#923541;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 3px 9px #24212430}.ut-stop{width:20px;height:20px;border-radius:6px;background:#701B27;border:2px solid #fff;box-shadow:0 2px 8px #24212438;color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900}.ut-traffic{width:22px;height:22px;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px #24212440}.leaflet-popup-content-wrapper{border-radius:10px}.leaflet-popup-content{font-size:12px;font-weight:700;margin:10px 13px}
</style></head><body><div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function(){
  var initial=${safeJson(data)};
  var map=L.map('map',{zoomControl:true,preferCanvas:true}).setView([initial.center?.latitude||18.8667,initial.center?.longitude||-97.7167],14);
  L.tileLayer(${safeJson(tileUrl)},{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap contributors</a>'}).addTo(map);
  var vehicles=L.layerGroup().addTo(map), overlays=L.layerGroup().addTo(map), vehicleMarkers=Object.create(null), current=initial, lastFocus='';
  var busSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 16V6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5V16M5 10h14M7 16v2m10-2v2M7 7h4m2 0h4M7 19h.01M17 19h.01M5 16h14"/></svg>';
  function icon(html,className,size){return L.divIcon({className:'ut-marker',html:html,iconSize:size,iconAnchor:[size[0]/2,size[1]/2]});}
  function tell(message){if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(message));else if(window.parent!==window)window.parent.postMessage(message,'*');}
  function escapeHtml(value){return String(value||'').replace(/[&<>"']/g,function(ch){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch];});}
  function animateMarker(marker, latitude, longitude){
    if(marker._utberFrame)cancelAnimationFrame(marker._utberFrame);
    var start=marker.getLatLng(), began=performance.now(), duration=700;
    var dLat=latitude-start.lat, dLon=longitude-start.lng;
    if(Math.abs(dLat)+Math.abs(dLon)<0.000001){marker.setLatLng([latitude,longitude]);return;}
    function step(now){var progress=Math.min(1,(now-began)/duration), eased=progress*(2-progress);marker.setLatLng([start.lat+dLat*eased,start.lng+dLon*eased]);if(progress<1)marker._utberFrame=requestAnimationFrame(step);else marker._utberFrame=0;}
    marker._utberFrame=requestAnimationFrame(step);
  }
  function update(data){current=data||current;overlays.clearLayers();var activeVehicles=Object.create(null);
    (current.vehicles||[]).forEach(function(v){
      if(!Number.isFinite(v.latitude)||!Number.isFinite(v.longitude))return;
      var id=String(v.id);activeVehicles[id]=true;
      var html='<div class="ut-van '+(v.selected?'selected':'')+'" style="border-color:'+v.color+'">'+busSvg+'<span>'+String(v.label).replace(/[<>"']/g,'')+'</span></div>';
      var m=vehicleMarkers[id];
      if(!m){m=L.marker([v.latitude,v.longitude],{icon:icon(html,'',[v.selected?52:48,42]),keyboard:true,title:'Unidad '+v.label+' - Ruta '+v.routeNumber}).addTo(vehicles);vehicleMarkers[id]=m;m.on('click',function(){var unit=this._utber;if(unit)tell({type:'unit',id:unit.id,latitude:unit.latitude,longitude:unit.longitude});});m.bindPopup('Ruta '+v.routeNumber+' - '+v.label);m._utberIconKey='';}
      m._utber=v;
      var iconKey=[v.selected?'1':'0',v.color,v.label,v.routeNumber].join(':');
      if(m._utberIconKey!==iconKey){m.setIcon(icon(html,'',[v.selected?52:48,42]));m._utberIconKey=iconKey;m.setPopupContent('Ruta '+v.routeNumber+' - '+v.label);}
      animateMarker(m,v.latitude,v.longitude);
    });
    Object.keys(vehicleMarkers).forEach(function(id){if(!activeVehicles[id]){var marker=vehicleMarkers[id];if(marker._utberFrame)cancelAnimationFrame(marker._utberFrame);vehicles.removeLayer(marker);delete vehicleMarkers[id];}});
    (current.stops||[]).forEach(function(stop){if(!Number.isFinite(stop.latitude)||!Number.isFinite(stop.longitude))return;var marker=L.marker([stop.latitude,stop.longitude],{icon:icon('<div class="ut-stop">B</div>','',[25,25]),title:stop.name}).addTo(overlays);marker.bindPopup('<b>'+escapeHtml(stop.name)+'</b><br>'+escapeHtml(stop.kind)+' · OpenStreetMap');});
    (current.traffic||[]).forEach(function(report){if(!Number.isFinite(report.latitude)||!Number.isFinite(report.longitude))return;var color=report.level==='congestionado'?'#e94d58':report.level==='lento'?'#f2a43a':'#21b88b';var marker=L.marker([report.latitude,report.longitude],{icon:icon('<div class="ut-traffic" style="background:'+color+'"></div>','',[28,28]),title:'Reporte de tráfico '+report.level}).addTo(overlays);marker.bindPopup('<b>Tráfico '+escapeHtml(report.level)+'</b><br>'+escapeHtml(report.label)+'<br>Reporte comunitario reciente');});
    if(current.user) L.marker([current.user.latitude,current.user.longitude],{icon:icon('<div class="ut-user"></div>','',[28,28]),interactive:false,zIndexOffset:700,title:'Tu ubicación'}).addTo(overlays);
    if(current.destination)L.marker([current.destination.latitude,current.destination.longitude],{icon:icon('<div class="ut-destination"></div>','',[28,34]),interactive:false,zIndexOffset:800,title:'Destino seleccionado'}).addTo(overlays);
    if(current.routeGeometry&&current.routeGeometry.length>1)L.polyline(current.routeGeometry,{color:'#102631',weight:10,opacity:.16,lineCap:'round',lineJoin:'round'}).addTo(overlays),L.polyline(current.routeGeometry,{color:'#13b892',weight:6,opacity:.96,lineCap:'round',lineJoin:'round'}).addTo(overlays);
    if(current.focus&&current.focus.key!==lastFocus){lastFocus=current.focus.key;map.flyTo([current.focus.point.latitude,current.focus.point.longitude],Math.max(map.getZoom(),15),{duration:.55});}
  }
  map.on('click',function(e){tell({type:'destination',latitude:e.latlng.lat,longitude:e.latlng.lng});});
  window.utberUpdate=update;window.addEventListener('message',function(e){var msg=e.data;if(typeof msg==='string'){try{msg=JSON.parse(msg)}catch(_){return}}if(msg&&msg.type==='update')update(msg.data);});
  update(initial);setTimeout(function(){map.invalidateSize()},250);window.addEventListener('resize',function(){map.invalidateSize()});
})();
</script></body></html>`;
}
