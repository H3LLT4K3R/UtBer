import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { AppScaffold, C, Card, LabelPill, RouteMark, SectionHeading, TopBar } from "@/components/utber-ui";
import { StreetMap } from "@/components/street-map";
import type { MapPoint, StreetMapData } from "@/components/street-map-source";
import { getNearbyBusStops, getStreetRoute, getTrafficReports, searchMapPlaces, submitTrafficReport } from "@/services/api";
import type { MapPlace, MapStop, StreetRoute, TrafficReport } from "@/services/api";
import { routes, TransitUnit, useTransit } from "@/services/transit-context";

const DEFAULT_CENTER = { latitude: 18.8667, longitude: -97.7167 };

export default function MapScreen() {
  const { width, height } = useWindowDimensions();
  const wide = width >= 950;
  const params = useLocalSearchParams<{ route?: string; destinationLat?: string; destinationLon?: string; destinationName?: string }>();
  const {
    units, enabledRoutes, serverConnected, gpsSharing, selectedRouteNumber,
    setSelectedRouteNumber, favoriteRoutes, toggleFavorite, alerts, setRouteAlert,
    checkRoadEta, reportOccupancy, trip,
  } = useTransit();
  const [location, setLocation] = React.useState<MapPoint | null>(null);
  const [locationBusy, setLocationBusy] = React.useState(false);
  const [locationMessage, setLocationMessage] = React.useState("");
  const [selectedUnitId, setSelectedUnitId] = React.useState<string | null>(null);
  const [filters, setFilters] = React.useState<string[]>(routes.map((route) => route.number));
  const [destination, setDestination] = React.useState<MapPoint | null>(null);
  const [destinationName, setDestinationName] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [places, setPlaces] = React.useState<MapPlace[]>([]);
  const [searchBusy, setSearchBusy] = React.useState(false);
  const [searchMessage, setSearchMessage] = React.useState("");
  const [streetRoute, setStreetRoute] = React.useState<StreetRoute | null>(null);
  const [routeBusy, setRouteBusy] = React.useState(false);
  const [routeMessage, setRouteMessage] = React.useState("");
  const [showOccupancy, setShowOccupancy] = React.useState(false);
  const [mapFocus, setMapFocus] = React.useState<{ point: MapPoint; key: string } | null>(null);
  const [nearbyStops, setNearbyStops] = React.useState<MapStop[]>([]);
  const [stopsSource, setStopsSource] = React.useState("");
  const [stopsBusy, setStopsBusy] = React.useState(false);
  const [trafficReports, setTrafficReports] = React.useState<TrafficReport[]>([]);
  const [trafficBusy, setTrafficBusy] = React.useState(false);
  const [showTrafficChoices, setShowTrafficChoices] = React.useState(false);
  const [trafficMessage, setTrafficMessage] = React.useState("");

  React.useEffect(() => {
    const routeParam = Array.isArray(params.route) ? params.route[0] : params.route;
    if (routeParam && routes.some((route) => route.number === routeParam)) setSelectedRouteNumber(routeParam);
  }, [params.route, setSelectedRouteNumber]);

  const route = routes.find((item) => item.number === selectedRouteNumber) ?? routes[2];
  const visibleUnits = units.filter((unit) => filters.includes(unit.routeNumber) && enabledRoutes.includes(unit.routeNumber) && unit.active && hasGps(unit));
  const routeUnits = visibleUnits.filter((unit) => unit.routeNumber === route.number);
  const selectedUnit = routeUnits.find((unit) => unit.id === selectedUnitId)
    ?? routeUnits.find((unit) => hasGps(unit))
    ?? routeUnits[0]
    ?? null;
  const gpsUnits = visibleUnits.filter(hasGps);
  const isFavorite = favoriteRoutes.includes(route.number);
  const alertMinutes = alerts[route.number] ?? null;
  const localCenter = destination ?? location ?? DEFAULT_CENTER;

  React.useEffect(() => {
    let cancelled = false;
    setStopsBusy(true);
    setStopsSource("");
    getNearbyBusStops(localCenter, 1800).then((result) => {
      if (!cancelled) {
        setNearbyStops(result.stops);
        setStopsSource(result.source);
      }
    }).catch(() => {
      if (!cancelled) setNearbyStops([]);
    }).finally(() => {
      if (!cancelled) setStopsBusy(false);
    });
    return () => { cancelled = true; };
  }, [localCenter.latitude, localCenter.longitude]);

  React.useEffect(() => {
    let cancelled = false;
    const refreshTraffic = async () => {
      try {
        const reports = await getTrafficReports(localCenter, 2500);
        if (!cancelled) setTrafficReports(reports);
      } catch {
        if (!cancelled) setTrafficReports([]);
      }
    };
    void refreshTraffic();
    const timer = setInterval(() => { void refreshTraffic(); }, 30_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [localCenter.latitude, localCenter.longitude]);
  React.useEffect(() => {
    if (mapFocus || !gpsUnits.length) return;
    const latest = [...gpsUnits].sort((a, b) => Date.parse(b.updatedAt ?? "") - Date.parse(a.updatedAt ?? ""))[0];
    if (!latest || !hasGps(latest)) return;
    setMapFocus({
      point: { latitude: latest.latitude!, longitude: latest.longitude! },
      key: `live-${latest.id}-${latest.updatedAt}`,
    });
  }, [gpsUnits, mapFocus]);

  const mapData: StreetMapData = {
    center: DEFAULT_CENTER,
    user: location,
    destination,
    vehicles: gpsUnits.map((unit) => ({
      id: unit.id,
      label: unit.label,
      routeNumber: unit.routeNumber,
      latitude: unit.latitude!,
      longitude: unit.longitude!,
      color: routes.find((item) => item.number === unit.routeNumber)?.color ?? C.mint,
      selected: selectedUnit?.id === unit.id,
    })),
    stops: nearbyStops.map((stop) => ({ id: stop.id, name: stop.name, kind: stop.kind, latitude: stop.latitude, longitude: stop.longitude })),
    traffic: trafficReports.map((report) => ({ id: report.id, level: report.level, label: report.label, latitude: report.latitude, longitude: report.longitude })),
    routeGeometry: streetRoute?.geometry ?? null,
    focus: mapFocus,
  };

  const chooseDestination = React.useCallback((point: MapPoint, name = "Punto seleccionado en el mapa", shouldFocus = false) => {
    setDestination(point);
    setDestinationName(name);
    setStreetRoute(null);
    setRouteMessage("");
    if (shouldFocus) setMapFocus({ point, key: `destination-${Date.now()}` });
  }, []);

  const appliedDestination = React.useRef("");
  React.useEffect(() => {
    const lat = Number(Array.isArray(params.destinationLat) ? params.destinationLat[0] : params.destinationLat);
    const lon = Number(Array.isArray(params.destinationLon) ? params.destinationLon[0] : params.destinationLon);
    const name = Array.isArray(params.destinationName) ? params.destinationName[0] : params.destinationName;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const key = `${lat},${lon},${name || ""}`;
    if (appliedDestination.current === key) return;
    appliedDestination.current = key;
    chooseDestination({ latitude: lat, longitude: lon }, name || "Destino seleccionado", true);
  }, [params.destinationLat, params.destinationLon, params.destinationName, chooseDestination]);

  const reportTraffic = async (level: TrafficReport["level"]) => {
    setTrafficBusy(true);
    setTrafficMessage("");
    const point = destination ?? location ?? (selectedUnit && hasGps(selectedUnit)
      ? { latitude: selectedUnit.latitude!, longitude: selectedUnit.longitude! }
      : DEFAULT_CENTER);
    const label = destinationName || (location ? "Mi ubicación" : "Punto de Tecamachalco");
    try {
      const result = await submitTrafficReport({ ...point, level, label });
      setTrafficReports((current) => [result.report, ...current.filter((item) => item.id !== result.report.id)]);
      setTrafficMessage("Reporte compartido por 30 minutos.");
      setShowTrafficChoices(false);
    } catch (error) {
      setTrafficMessage(error instanceof Error ? error.message : "No pudimos compartir el reporte.");
    } finally {
      setTrafficBusy(false);
    }
  };

  const locate = async () => {
    setLocationBusy(true);
    setLocationMessage("");
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setLocationMessage("Permite el acceso a la ubicación para centrar el mapa.");
        return;
      }
      const point = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const currentPoint = { latitude: point.coords.latitude, longitude: point.coords.longitude };
      setLocation(currentPoint);
      setMapFocus({ point: currentPoint, key: `my-location-${Date.now()}` });
      setLocationMessage("Tu ubicación está visible solo en este dispositivo.");
    } catch {
      setLocationMessage("No pudimos obtener tu ubicación. Revisa el permiso del dispositivo.");
    } finally {
      setLocationBusy(false);
    }
  };

  const searchPlace = async () => {
    const search = query.trim();
    if (search.length < 3) {
      setSearchMessage("Escribe al menos 3 caracteres para buscar.");
      return;
    }
    setSearchBusy(true);
    setSearchMessage("");
    try {
      const results = await searchMapPlaces(search, location ?? destination ?? DEFAULT_CENTER);
      setPlaces(results);
      if (!results.length) setSearchMessage("No encontramos ese lugar. Prueba con otra referencia.");
    } catch (error) {
      setSearchMessage(error instanceof Error ? error.message : "No pudimos buscar ese lugar.");
    } finally {
      setSearchBusy(false);
    }
  };

  const selectPlace = (place: MapPlace) => {
    const point = { latitude: place.latitude, longitude: place.longitude };
    const name = place.name.split(",").slice(0, 2).join(",");
    chooseDestination(point, name, true);
    setPlaces([]);
    setQuery(name);
    setSearchMessage("Destino seleccionado. Puedes ajustar el punto tocando el mapa.");
  };

  const calculateStreetRoute = async () => {
    if (!selectedUnit || !hasGps(selectedUnit)) {
      setRouteMessage("Necesitas una combi con GPS real para calcular su llegada.");
      return;
    }
    if (!destination) {
      setRouteMessage("Busca un lugar o toca el mapa para elegir tu destino.");
      return;
    }
    setRouteBusy(true);
    setRouteMessage("");
    try {
      const result = await getStreetRoute(
        { latitude: selectedUnit.latitude!, longitude: selectedUnit.longitude! },
        destination,
      );
      setStreetRoute(result);
      const minutes = Math.max(1, Math.ceil(result.durationSeconds / 60));
      checkRoadEta(route.number, selectedUnit.label, minutes);
    } catch (error) {
      setStreetRoute(null);
      setRouteMessage(error instanceof Error ? error.message : "No se pudo calcular la ruta por calles.");
    } finally {
      setRouteBusy(false);
    }
  };

  const selectUnit = (id: string, point: MapPoint) => {
    const unit = units.find((item) => item.id === id);
    if (unit) setSelectedRouteNumber(unit.routeNumber);
    setSelectedUnitId(id);
    setStreetRoute(null);
    setMapFocus({ point, key: `unit-${id}-${Date.now()}` });
  };

  const onReport = (occupancy: TransitUnit["occupancy"]) => {
    if (!selectedUnit) return;
    reportOccupancy(selectedUnit.id, occupancy);
    setShowOccupancy(false);
  };

  const mapHeight = width < 620
    ? Math.max(350, Math.min(height * 0.47, 500))
    : wide ? Math.max(500, Math.min(height * 0.65, 720)) : 450;

  return (
    <AppScaffold activeTab="map" contentStyle={wide ? styles.wideContent : undefined}>
      <TopBar section="mapa en vivo" back />
      <View style={[styles.headingRow, wide && styles.headingWide]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.overline}>TECAMACHALCO · CALLES REALES</Text>
          <Text style={styles.title}>Muévete con tiempo.</Text>
          <Text style={styles.subTitle}>Consulta el mapa, elige tu destino y encuentra una combi con GPS.</Text>
        </View>
        {trip && gpsSharing && serverConnected
          ? <LabelPill color={C.mintDark}>GPS compartido</LabelPill>
          : trip && gpsSharing
            ? <LabelPill color={C.amber} soft="#332718">GPS de este dispositivo</LabelPill>
            : <LabelPill color={gpsUnits.length ? C.mintDark : C.amber} soft={gpsUnits.length ? C.mintSoft : "#332718"}>{gpsUnits.length ? `${gpsUnits.length} con GPS` : "Esperando GPS"}</LabelPill>}
      </View>

      <View style={[styles.columns, wide && styles.columnsWide]}>
        <View style={styles.mapColumn}>
          <Text style={styles.routeLineNote}>Los filtros de línea son de muestra; el mapa solo coloca unidades cuando comparten GPS real.</Text>
          <View style={styles.routePills}>
            {routes.map((item) => {
              const active = selectedRouteNumber === item.number;
              const liveCount = visibleUnits.filter((unit) => unit.routeNumber === item.number && hasGps(unit)).length;
              return (
                <Pressable key={item.number} onPress={() => { setSelectedRouteNumber(item.number); setSelectedUnitId(null); setStreetRoute(null); setMapFocus(null); }} style={[styles.routePill, active && { backgroundColor: item.color, borderColor: item.color }]}>
                  <View style={[styles.pillDot, { backgroundColor: active ? "#FFFFFF" : item.color }]} />
                  <Text style={[styles.routePillText, active && styles.routePillTextActive]}>Ruta {item.number}</Text>
                  <Text style={[styles.routePillEta, active && styles.routePillTextActive]}>{liveCount ? `${liveCount} GPS` : "—"}</Text>
                </Pressable>
              );
            })}
            <Pressable onPress={() => setFilters((current) => current.length === routes.length ? [route.number] : routes.map((item) => item.number))} style={[styles.iconAction, filters.length !== routes.length && styles.iconActionActive]} accessibilityLabel="Filtrar rutas">
                <Ionicons name="options-outline" size={17} color={filters.length !== routes.length ? "#FFFFFF" : C.ink} />
            </Pressable>
          </View>

          <View style={styles.searchArea}>
            <View style={styles.searchBar}>
              <Ionicons name="search" size={18} color={C.muted} />
              <TextInput
                value={query}
                onChangeText={(value) => { setQuery(value); setSearchMessage(""); }}
                onSubmitEditing={() => { void searchPlace(); }}
                returnKeyType="search"
                placeholder="Busca una calle, colonia o lugar"
                placeholderTextColor={C.muted}
                style={styles.searchInput}
                accessibilityLabel="Buscar destino"
              />
              {query.length > 0 ? <Pressable onPress={() => { setQuery(""); setPlaces([]); setSearchMessage(""); }} style={styles.clearSearch} accessibilityLabel="Limpiar búsqueda"><Ionicons name="close-circle" size={18} color={C.muted} /></Pressable> : null}
              <Pressable onPress={() => { void searchPlace(); }} disabled={searchBusy} style={styles.searchButton} accessibilityLabel="Buscar lugar">
                {searchBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />}
              </Pressable>
            </View>
            {places.length > 0 ? <View style={styles.searchResults}>{places.map((place) => (
              <Pressable key={place.id} onPress={() => selectPlace(place)} style={styles.placeResult}>
                <View style={styles.placeIcon}><Ionicons name="location-outline" size={16} color={C.mintDark} /></View>
                <View style={{ flex: 1 }}><Text numberOfLines={2} style={styles.placeName}>{place.name}</Text><Text style={styles.placeType}>{place.type}</Text></View>
                <Ionicons name="chevron-forward" size={15} color={C.muted} />
              </Pressable>
            ))}</View> : null}
            {searchMessage ? <Text style={styles.inlineMessage}>{searchMessage}</Text> : null}
          </View>

          <View style={[styles.mapStage, { height: mapHeight }]}>
            <StreetMap
              data={mapData}
              onDestination={(point) => chooseDestination(point)}
              onSelectUnit={selectUnit}
            />
            <View style={styles.mapTools}>
              <Pressable onPress={() => { void locate(); }} style={styles.mapTool} accessibilityLabel="Encontrar mi ubicación">
                {locationBusy ? <ActivityIndicator size="small" color={C.mintDark} /> : <Ionicons name="locate-outline" size={19} color={C.mintDark} />}
              </Pressable>
              {destination ? <Pressable onPress={() => { setDestination(null); setDestinationName(""); setStreetRoute(null); setRouteMessage(""); }} style={styles.mapTool} accessibilityLabel="Quitar destino"><Ionicons name="close-outline" size={19} color={C.ink} /></Pressable> : null}
            </View>
            <View style={styles.mapStatus}>
              <View style={[styles.liveDot, gpsUnits.length > 0 && styles.liveDotOn]} />
              <Text style={styles.mapStatusText}>{gpsUnits.length ? `${gpsUnits.length} unidad${gpsUnits.length === 1 ? "" : "es"} con GPS` : "Esperando GPS de conductores"}</Text>
            </View>
          </View>
          {locationMessage ? <Text style={styles.locationMessage}>{locationMessage}</Text> : null}
          <View style={styles.mapLegend}>
            <View style={styles.legendItem}><Ionicons name="bus" size={15} color={C.ink} /><Text style={styles.legendText}>Unidad con GPS</Text></View>
            <View style={styles.legendItem}><View style={styles.stopLegendDot}><Text style={styles.stopLegendText}>B</Text></View><Text style={styles.legendText}>Parada OSM</Text></View>
            <View style={styles.legendItem}><View style={styles.userLegendDot} /><Text style={styles.legendText}>Tu ubicación</Text></View>
            <View style={styles.legendItem}><View style={styles.destLegendPin} /><Text style={styles.legendText}>Destino</Text></View>
          </View>
        </View>

        <View style={styles.detailsColumn}>
          <Card style={styles.detailCard}>
            <View style={styles.detailHeader}>
              <RouteMark number={route.number} color={route.color} size={46} />
              <View style={styles.detailIdentity}>
                <Text style={styles.detailName}>{route.name}</Text>
                <Text style={styles.detailDirection}>{route.stops[0]} → {route.stops[route.stops.length - 1]}</Text>
              </View>
              <Pressable onPress={() => toggleFavorite(route.number)} style={styles.roundAction} accessibilityLabel={isFavorite ? "Quitar de favoritos" : "Guardar ruta favorita"}>
                <Ionicons name={isFavorite ? "heart" : "heart-outline"} size={18} color={isFavorite ? C.coral : C.ink} />
              </Pressable>
            </View>

            <View style={styles.arrivalHero}>
              <View style={{ flex: 1 }}>
                <Text style={styles.arrivalEyebrow}>ETA VIAL · SIN TRÁFICO EN VIVO</Text>
                <Text style={styles.arrivalValue}>{streetRoute ? `${Math.max(1, Math.ceil(streetRoute.durationSeconds / 60))} min` : "—"}</Text>
                <Text style={styles.arrivalMeta}>
                  {streetRoute ? `${formatDistance(streetRoute.distanceMeters)} desde ${selectedUnit?.label ?? "la combi"}` : destinationName ? `Destino: ${destinationName}` : "Selecciona destino y una unidad con GPS"}
                </Text>
              </View>
              <View style={styles.arrivalIcon}><Ionicons name="navigate" size={21} color="#FFFFFF" /></View>
            </View>
            <Text style={styles.estimateNote}>Estimación de conducción desde una unidad con GPS. No equivale al tiempo de viaje de una combi ni incluye tráfico en vivo.</Text>

            <View style={styles.destinationRow}>
              <View style={styles.destinationIcon}><Ionicons name="flag-outline" size={16} color={C.mintDark} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.nextStopLabel}>DESTINO</Text>
                <Text numberOfLines={1} style={styles.nextStopName}>{destinationName || "Busca o toca el mapa"}</Text>
              </View>
              {location ? <Pressable onPress={() => chooseDestination(location, "Mi ubicación", true)} style={styles.useMyLocation}><Text style={styles.changeStop}>Usar mi ubicación</Text></Pressable> : null}
            </View>

            <Pressable onPress={() => { void calculateStreetRoute(); }} disabled={routeBusy} style={[styles.calculateButton, (!destination || !selectedUnit || !hasGps(selectedUnit)) && styles.calculateButtonDisabled]}>
              {routeBusy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="navigate-circle-outline" size={18} color="#FFFFFF" />}
              <Text style={styles.calculateText}>{routeBusy ? "Calculando ruta" : "Ver ruta y tiempo"}</Text>
            </Pressable>
            {routeMessage ? <Text style={styles.inlineMessage}>{routeMessage}</Text> : null}

            <View style={styles.actionDivider} />
            <View style={styles.alertHeading}>
              <View style={styles.alertIcon}><Ionicons name="notifications-outline" size={16} color="#FFFFFF" /></View>
              <View style={{ flex: 1 }}><Text style={styles.alertTitle}>Aviso de llegada</Text><Text style={styles.alertSub}>Se activa cuando calculas una ETA real por calles.</Text></View>
              <Pressable onPress={() => setRouteAlert(route.number, alertMinutes === null ? 5 : null)} style={[styles.switch, alertMinutes !== null && styles.switchOn]} accessibilityRole="switch" accessibilityState={{ checked: alertMinutes !== null }}>
                <View style={[styles.switchKnob, alertMinutes !== null && styles.switchKnobOn]} />
              </Pressable>
            </View>
            {alertMinutes !== null ? <View style={styles.thresholdRow}>{[3, 5, 10].map((minutes) => <Pressable key={minutes} onPress={() => setRouteAlert(route.number, minutes)} style={[styles.threshold, alertMinutes === minutes && styles.thresholdActive]}><Text style={[styles.thresholdText, alertMinutes === minutes && styles.thresholdTextActive]}>{minutes} min</Text></Pressable>)}</View> : null}

            <View style={styles.detailButtons}>
              <Pressable onPress={() => setShowOccupancy(!showOccupancy)} style={styles.secondaryButton}><Ionicons name="people-outline" size={16} color={C.ink} /><Text style={styles.secondaryButtonText}>Reportar aforo</Text></Pressable>
            </View>
            {showOccupancy ? <View style={styles.reportBox}><Text style={styles.reportTitle}>¿Cómo va la unidad {selectedUnit?.label ?? "seleccionada"}?</Text><View style={styles.reportOptions}>{(["Baja", "Media", "Alta"] as TransitUnit["occupancy"][]).map((occupancy) => <Pressable key={occupancy} onPress={() => onReport(occupancy)} style={[styles.reportOption, selectedUnit?.occupancy === occupancy && styles.reportOptionCurrent]}><Ionicons name={occupancy === "Baja" ? "people-outline" : occupancy === "Media" ? "people" : "person"} size={15} color={C.ink} /><Text style={styles.reportOptionText}>{occupancy}</Text></Pressable>)}</View></View> : null}
          </Card>

          <Card style={styles.stopsCard}>
            <View style={styles.stopsHeading}>
              <View style={styles.stopsHeadingIcon}><Ionicons name="bus-outline" size={16} color={C.mintDark} /></View>
              <View style={{ flex: 1 }}><Text style={styles.stopsTitle}>Paradas cercanas</Text><Text style={styles.stopsSubtitle}>{stopsSource.includes("parcial") ? "Búsqueda parcial en OpenStreetMap" : "Puntos registrados en OpenStreetMap"}</Text></View>
              {stopsBusy ? <ActivityIndicator size="small" color={C.mintDark} /> : <Text style={styles.stopCount}>{nearbyStops.length}</Text>}
            </View>
            {nearbyStops.length ? nearbyStops.slice(0, 7).map((stop) => {
              const traffic = nearestTraffic(stop, trafficReports);
              const trafficLabel = traffic && distanceBetween(stop, traffic) <= 250
                ? `Tráfico ${traffic.level} · ${timeAgo(traffic.reportedAt)}`
                : "Sin reporte reciente de tráfico";
              return <Pressable key={stop.id} onPress={() => chooseDestination({ latitude: stop.latitude, longitude: stop.longitude }, stop.name, true)} style={styles.stopListRow}>
                <View style={styles.stopListDot}><Ionicons name={stop.kind === "Terminal" ? "bus" : "location"} size={13} color="#FFFFFF" /></View>
                <View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={1} style={styles.stopListName}>{stop.name}</Text><Text style={styles.stopListMeta}>{trafficLabel}</Text></View>
                <Ionicons name="chevron-forward" size={15} color={C.muted} />
              </Pressable>;
            }) : <Text style={styles.noStops}>{stopsBusy ? "Buscando paradas cercanas…" : "No hay paradas etiquetadas en esta zona del mapa."}</Text>}
            <Text style={styles.stopSourceNote}>La cobertura depende de lo que está registrado en el mapa colaborativo.</Text>
          </Card>

          <Card style={styles.trafficCard}>
            <View style={styles.trafficHeader}>
              <View style={styles.trafficIcon}><Ionicons name="speedometer-outline" size={17} color={C.lime} /></View>
              <View style={{ flex: 1 }}><Text style={styles.trafficTitle}>Tráfico de la zona</Text><Text style={styles.trafficSubtitle}>{trafficReports.length ? `${trafficReports.length} reporte${trafficReports.length === 1 ? "" : "s"} comunitario${trafficReports.length === 1 ? "" : "s"} reciente${trafficReports.length === 1 ? "" : "s"}` : "Sin reportes recientes"}</Text></View>
              <Pressable onPress={() => setShowTrafficChoices((current) => !current)} style={styles.trafficReportButton} accessibilityLabel="Reportar condiciones de tráfico"><Ionicons name="add" size={16} color="#FFFFFF" /><Text style={styles.trafficReportText}>Reportar</Text></Pressable>
            </View>
            <Text style={styles.trafficNote}>Reportes de personas en el mapa, vigentes 30 min. No son datos de sensores ni tráfico automático.</Text>
            {showTrafficChoices ? <View style={styles.trafficChoices}>
              {(["fluido", "lento", "congestionado"] as TrafficReport["level"][]).map((level) => <Pressable key={level} disabled={trafficBusy} onPress={() => { void reportTraffic(level); }} style={[styles.trafficChoice, trafficBusy && styles.trafficChoiceDisabled]}><View style={[styles.trafficDot, level === "fluido" ? styles.trafficDotClear : level === "lento" ? styles.trafficDotSlow : styles.trafficDotHeavy]} /><Text style={styles.trafficChoiceText}>{level === "fluido" ? "Fluido" : level === "lento" ? "Lento" : "Congestionado"}</Text></Pressable>)}
            </View> : null}
            {trafficMessage ? <Text style={styles.trafficMessage}>{trafficMessage}</Text> : null}
            {trafficReports.slice(0, 4).map((report) => <View key={report.id} style={styles.trafficReportRow}>
              <View style={[styles.trafficDot, report.level === "fluido" ? styles.trafficDotClear : report.level === "lento" ? styles.trafficDotSlow : styles.trafficDotHeavy]} />
              <Text numberOfLines={1} style={styles.trafficReportLabel}>{report.label}</Text><Text style={styles.trafficReportTime}>{timeAgo(report.reportedAt)}</Text>
            </View>)}
          </Card>

          <Card style={styles.unitsCard}>
            <SectionHeading title="Unidades de la zona" action={filters.length === routes.length ? undefined : "Mostrar todas"} onAction={() => setFilters(routes.map((item) => item.number))} />
            {visibleUnits.length ? visibleUnits.slice(0, 6).map((unit) => {
              const unitRoute = routes.find((item) => item.number === unit.routeNumber)!;
              const selected = selectedUnit?.id === unit.id;
              const live = hasGps(unit);
              return (
                <Pressable key={unit.id} onPress={() => { setSelectedRouteNumber(unit.routeNumber); setSelectedUnitId(unit.id); setStreetRoute(null); if (live) setMapFocus({ point: { latitude: unit.latitude!, longitude: unit.longitude! }, key: `unit-row-${unit.id}-${Date.now()}` }); }} style={[styles.unitRow, selected && styles.unitRowSelected]}>
                  <View style={[styles.unitBusIcon, { backgroundColor: `${unitRoute.color}1A` }]}><Ionicons name="bus" size={16} color={unitRoute.color} /></View>
                  <View style={{ flex: 1 }}><Text style={styles.unitName}>{unit.label} · Ruta {unit.routeNumber}</Text><Text style={styles.unitOccupancy}>{live ? `GPS activo · ${unit.occupancy.toLowerCase()} ocupación` : `Unidad registrada · aforo ${unit.occupancy.toLowerCase()}`}</Text></View>
                  <View style={styles.unitEta}><Text style={[styles.unitEtaValue, !live && styles.unitEtaMuted]}>{live ? "En vivo" : "Sin GPS"}</Text><Text style={styles.unitEtaCaption}>{live && unit.updatedAt ? `Act. ${timeAgo(unit.updatedAt)}` : "ETA disponible en GPS"}</Text></View>
                </Pressable>
              );
            }) : <Text style={styles.noUnits}>No hay unidades visibles. Activa otra ruta o vuelve a consultar después.</Text>}
            <Text style={styles.unitNote}>Solo las unidades que comparten GPS aparecen sobre las calles del mapa. Los horarios estimados de muestra no se muestran como tiempos reales.</Text>
          </Card>

          <View style={styles.routeDataNote}>
            <Ionicons name="information-circle-outline" size={17} color={C.muted} />
            <Text style={styles.routeDataText}>Las líneas oficiales de combi necesitan datos verificados de sus operadores. Las paradas marcadas en el mapa vienen de OpenStreetMap.</Text>
          </View>
        </View>
      </View>
    </AppScaffold>
  );
}

function hasGps(unit: TransitUnit) {
  const updatedAt = unit.updatedAt ? Date.parse(unit.updatedAt) : Number.NaN;
  const fresh = Number.isFinite(updatedAt) && Date.now() - updatedAt <= 30_000;
  return Boolean(unit.live && fresh && Number.isFinite(unit.latitude) && Number.isFinite(unit.longitude));
}

function formatDistance(meters: number) {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}

function distanceBetween(a: MapPoint, b: MapPoint) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const factor = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(factor), Math.sqrt(1 - factor));
}

function nearestTraffic(point: MapPoint, reports: TrafficReport[]) {
  return [...reports].sort((a, b) => distanceBetween(point, a) - distanceBetween(point, b))[0] ?? null;
}

function timeAgo(date: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (seconds < 60) return "ahora";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  return `${Math.floor(seconds / 3600)} h`;
}

const styles = StyleSheet.create({
  wideContent: { maxWidth: 1480, paddingHorizontal: 36 },
  headingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 17 },
  headingWide: { marginBottom: 21 },
  overline: { color: C.mintDark, fontSize: 9, fontWeight: "900", letterSpacing: 1.2 },
  title: { color: C.ink, fontSize: 26, fontWeight: "900", letterSpacing: -0.7, marginTop: 5 },
  subTitle: { color: C.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  columns: { gap: 15 },
  columnsWide: { flexDirection: "row", alignItems: "flex-start", gap: 20 },
  mapColumn: { flex: 1.15, minWidth: 0 },
  routeLineNote: { color: C.muted, fontSize: 8, lineHeight: 12, paddingHorizontal: 3, marginBottom: 7 },
  detailsColumn: { flex: 0.85, gap: 12, minWidth: 0 },
  routePills: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7, marginBottom: 10 },
  routePill: { flexDirection: "row", minHeight: 36, alignItems: "center", gap: 7, paddingHorizontal: 11, borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  routePillText: { fontSize: 10, fontWeight: "800", color: C.ink },
  routePillTextActive: { color: "#FFFFFF" },
  routePillEta: { color: C.muted, fontSize: 9, fontWeight: "800" },
  iconAction: { width: 36, height: 36, borderRadius: 13, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" },
  iconActionActive: { backgroundColor: C.lime, borderColor: C.lime },
  searchArea: { zIndex: 9, marginBottom: 10 },
  searchBar: { minHeight: 49, paddingHorizontal: 11, flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line },
  searchInput: { flex: 1, color: C.ink, fontSize: 12, paddingVertical: 10 },
  clearSearch: { width: 24, height: 30, alignItems: "center", justifyContent: "center" },
  searchButton: { height: 34, width: 38, alignItems: "center", justifyContent: "center", backgroundColor: C.lime, borderRadius: 11 },
  searchResults: { position: "absolute", left: 0, right: 0, top: 53, backgroundColor: C.card, borderRadius: 15, borderColor: C.line, borderWidth: 1, overflow: "hidden", shadowColor: C.navy, shadowOpacity: 0.13, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 8 },
  placeResult: { minHeight: 57, flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 11, paddingVertical: 8, borderBottomWidth: 1, borderColor: C.line },
  placeIcon: { width: 31, height: 31, borderRadius: 11, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  placeName: { color: C.ink, fontSize: 10, fontWeight: "700", lineHeight: 14 },
  placeType: { color: C.muted, fontSize: 8, marginTop: 3, textTransform: "capitalize" },
  inlineMessage: { color: C.muted, fontSize: 9, lineHeight: 14, paddingHorizontal: 3, marginTop: 6 },
  mapStage: { position: "relative", width: "100%", overflow: "hidden", borderRadius: 24, backgroundColor: C.canvas, borderWidth: 1, borderColor: C.line, zIndex: 1 },
  mapTools: { position: "absolute", right: 11, top: 11, gap: 7 },
  mapTool: { height: 39, width: 39, borderRadius: 14, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", shadowColor: C.navy, shadowOpacity: 0.12, shadowRadius: 7, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  mapStatus: { position: "absolute", bottom: 12, left: 11, maxWidth: "75%", minHeight: 30, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "rgba(255,255,255,0.96)", paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: C.line },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.amber },
  liveDotOn: { backgroundColor: C.mintDark },
  mapStatusText: { color: "#102631", fontSize: 9, fontWeight: "800" },
  locationMessage: { color: C.muted, fontSize: 10, paddingHorizontal: 3, marginTop: 7 },
  mapLegend: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 14, paddingHorizontal: 5, marginTop: 11 },
  stopLegendDot: { width: 14, height: 14, borderRadius: 5, backgroundColor: C.mintDark, alignItems: "center", justifyContent: "center" },
  stopLegendText: { color: "#FFFFFF", fontSize: 8, fontWeight: "900" },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendText: { color: C.muted, fontSize: 9, fontWeight: "700" },
  userLegendDot: { width: 10, height: 10, borderRadius: 6, backgroundColor: C.mintDark, borderWidth: 2, borderColor: "#FFFFFF" },
  destLegendPin: { width: 10, height: 10, borderRadius: 7, backgroundColor: C.coral },
  detailCard: { padding: 15, borderRadius: 22 },
  stopsCard: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 11, borderRadius: 21, marginTop: 11 },
  stopsHeading: { flexDirection: "row", alignItems: "center", gap: 9, paddingBottom: 8 },
  stopsHeadingIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  stopsTitle: { color: C.ink, fontSize: 11, fontWeight: "900" },
  stopsSubtitle: { color: C.muted, fontSize: 8, marginTop: 3 },
  stopCount: { color: C.mintDark, fontSize: 12, fontWeight: "900" },
  stopListRow: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderColor: C.line },
  stopListDot: { width: 27, height: 27, borderRadius: 9, backgroundColor: C.mintDark, alignItems: "center", justifyContent: "center" },
  stopListName: { color: C.ink, fontSize: 9, fontWeight: "800" },
  stopListMeta: { color: C.muted, fontSize: 8, marginTop: 3 },
  noStops: { color: C.muted, fontSize: 9, lineHeight: 13, paddingVertical: 8 },
  stopSourceNote: { color: C.muted, fontSize: 7, lineHeight: 11, marginTop: 5 },
  trafficCard: { padding: 14, borderRadius: 20, marginTop: 11 },
  trafficHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  trafficIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: "#2B1D42", alignItems: "center", justifyContent: "center" },
  trafficTitle: { color: C.ink, fontSize: 11, fontWeight: "900" },
  trafficSubtitle: { color: C.muted, fontSize: 8, marginTop: 3 },
  trafficReportButton: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, borderRadius: 10, backgroundColor: "#8E37DD" },
  trafficReportText: { color: "#FFFFFF", fontSize: 8, fontWeight: "900" },
  trafficNote: { color: C.muted, fontSize: 8, lineHeight: 12, marginTop: 8 },
  trafficChoices: { flexDirection: "row", gap: 5, marginTop: 10 },
  trafficChoice: { flex: 1, minHeight: 33, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, borderRadius: 10, backgroundColor: C.canvas },
  trafficChoiceDisabled: { opacity: 0.5 },
  trafficChoiceText: { color: C.ink, fontSize: 7, fontWeight: "800" },
  trafficDot: { width: 8, height: 8, borderRadius: 5 },
  trafficDotClear: { backgroundColor: "#20AE85" },
  trafficDotSlow: { backgroundColor: "#ECA333" },
  trafficDotHeavy: { backgroundColor: "#E5585C" },
  trafficMessage: { color: C.mintDark, fontSize: 8, marginTop: 7 },
  trafficReportRow: { minHeight: 30, flexDirection: "row", alignItems: "center", gap: 7, borderTopWidth: 1, borderColor: C.line, marginTop: 5 },
  trafficReportLabel: { flex: 1, color: C.ink, fontSize: 8, fontWeight: "700" },
  trafficReportTime: { color: C.muted, fontSize: 7 },
  detailHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  detailIdentity: { flex: 1, minWidth: 0 },
  detailName: { color: C.ink, fontSize: 13, fontWeight: "900" },
  detailDirection: { color: C.muted, fontSize: 9, marginTop: 4 },
  roundAction: { width: 35, height: 35, backgroundColor: C.canvas, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  arrivalHero: { minHeight: 95, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: C.navy, borderRadius: 18, padding: 14, marginTop: 14 },
  arrivalEyebrow: { color: "#A9C1BE", fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  arrivalValue: { color: C.lime, fontSize: 25, fontWeight: "900", marginTop: 4 },
  arrivalMeta: { color: "#D0DDDA", fontSize: 9, lineHeight: 14, marginTop: 2 },
  arrivalIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.lime, alignItems: "center", justifyContent: "center" },
  estimateNote: { color: C.muted, fontSize: 8, lineHeight: 12, paddingHorizontal: 3, marginTop: 7 },
  destinationRow: { minHeight: 59, flexDirection: "row", alignItems: "center", gap: 9, marginTop: 7 },
  destinationIcon: { width: 32, height: 32, borderRadius: 11, backgroundColor: C.mintSoft, alignItems: "center", justifyContent: "center" },
  nextStopLabel: { color: C.muted, fontSize: 7, fontWeight: "900", letterSpacing: 0.8 },
  nextStopName: { color: C.ink, fontSize: 10, fontWeight: "800", marginTop: 3 },
  useMyLocation: { paddingLeft: 4 },
  changeStop: { color: C.mintDark, fontSize: 9, fontWeight: "800" },
  calculateButton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: C.lime, borderRadius: 14, marginTop: 3 },
  calculateButtonDisabled: { opacity: 0.72 },
  calculateText: { color: "#FFFFFF", fontSize: 11, fontWeight: "900" },
  actionDivider: { height: 1, backgroundColor: C.line, marginTop: 13, marginBottom: 11 },
  alertHeading: { flexDirection: "row", alignItems: "center", gap: 9 },
  alertIcon: { height: 31, width: 31, borderRadius: 11, backgroundColor: C.lime, alignItems: "center", justifyContent: "center" },
  alertTitle: { color: C.ink, fontSize: 10, fontWeight: "800" },
  alertSub: { color: C.muted, fontSize: 8, lineHeight: 12, marginTop: 3 },
  switch: { width: 37, height: 22, padding: 3, borderRadius: 12, backgroundColor: "#39445A", justifyContent: "center" },
  switchOn: { backgroundColor: C.mint },
  switchKnob: { width: 16, height: 16, borderRadius: 9, backgroundColor: "#FFFFFF" },
  switchKnobOn: { alignSelf: "flex-end" },
  thresholdRow: { flexDirection: "row", gap: 7, marginTop: 10, marginLeft: 40 },
  threshold: { flex: 1, height: 29, borderRadius: 10, backgroundColor: C.canvas, alignItems: "center", justifyContent: "center" },
  thresholdActive: { backgroundColor: C.mintSoft, borderWidth: 1, borderColor: C.mintDark },
  thresholdText: { color: C.muted, fontSize: 9, fontWeight: "800" },
  thresholdTextActive: { color: C.mintDark },
  detailButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  secondaryButton: { flex: 1, minWidth: 130, minHeight: 41, borderRadius: 13, backgroundColor: C.canvas, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 7 },
  secondaryButtonText: { color: C.ink, fontSize: 10, fontWeight: "800" },
  reportBox: { padding: 11, borderRadius: 14, backgroundColor: C.mintSoft, marginTop: 10 },
  reportTitle: { color: C.ink, fontSize: 10, fontWeight: "800" },
  reportOptions: { flexDirection: "row", gap: 6, marginTop: 8 },
  reportOption: { flex: 1, minHeight: 34, borderRadius: 10, backgroundColor: C.card, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  reportOptionCurrent: { borderWidth: 1, borderColor: C.mint },
  reportOptionText: { color: C.ink, fontSize: 9, fontWeight: "700" },
  unitsCard: { paddingHorizontal: 14, paddingTop: 3, paddingBottom: 12, borderRadius: 22 },
  unitRow: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 9, borderTopWidth: 1, borderColor: C.line, paddingHorizontal: 4 },
  unitRowSelected: { backgroundColor: C.mintSoft, borderRadius: 12, paddingHorizontal: 7 },
  unitBusIcon: { height: 32, width: 32, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  unitName: { color: C.ink, fontSize: 10, fontWeight: "800" },
  unitOccupancy: { color: C.muted, fontSize: 8, marginTop: 3 },
  unitEta: { alignItems: "flex-end", maxWidth: 95 },
  unitEtaValue: { color: C.mintDark, fontSize: 10, fontWeight: "900" },
  unitEtaMuted: { color: C.muted },
  unitEtaCaption: { color: C.muted, fontSize: 7, textAlign: "right", marginTop: 3 },
  noUnits: { color: C.muted, fontSize: 10, paddingVertical: 12 },
  unitNote: { color: C.muted, fontSize: 8, lineHeight: 12, marginTop: 8 },
  routeDataNote: { flexDirection: "row", gap: 8, alignItems: "flex-start", paddingHorizontal: 4, paddingTop: 2 },
  routeDataText: { flex: 1, color: C.muted, fontSize: 9, lineHeight: 14 },
});
