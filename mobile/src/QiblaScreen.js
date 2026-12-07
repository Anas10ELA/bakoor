import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import { t } from "@/lib/i18n";
import { validCoordinates } from "@/lib/geolocation";
import { distanceToKaaba, facingQibla, qiblaBearing, qiblaTurn, smoothHeading } from "@/lib/qibla";
import { LocateFixed, X } from "./icons";
import { askDeviceLocation, locationAllowed, quietDeviceLocation, watchHeading } from "./location";
import { feedback } from "./feedback";
import { colors, radius } from "./theme";
import { Button, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

const SIZE = 260;
const CENTER = SIZE / 2;
const RING = 112;
// No reading after this long: the phone has no compass that reaches the app.
const COMPASS_WAIT_MS = 3000;

// A point on the dial, `angle` degrees clockwise from its top.
const onDial = (angle, distance) => {
  const value = (angle * Math.PI) / 180;
  return { x: CENTER + distance * Math.sin(value), y: CENTER - distance * Math.cos(value) };
};

// «اتجاه القبلة» (letter Y): a compass that turns with the phone, the Kaaba
// as a gold mark on it, and how far to turn. The direction comes from the
// approximate location (the account's, when the person chose the phone's
// location; else read now and kept only on this screen). Android gives the
// compass only once the location is allowed, so the permission is asked
// for here, after a tap, like «استخدم موقعي».
export default function QiblaScreen({ preference = null, onClose }) {
  const insets = useSafeAreaInsets();
  const saved = preference?.location_source === "gps" && validCoordinates(Number(preference?.latitude), Number(preference?.longitude))
    ? { latitude: Number(preference.latitude), longitude: Number(preference.longitude) }
    : null;
  const [place, setPlace] = useState(saved);
  const [allowed, setAllowed] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [heading, setHeading] = useState(null);
  const [accuracy, setAccuracy] = useState(3);
  const [noCompass, setNoCompass] = useState(false);
  const reading = useRef(false);

  useEffect(() => {
    let alive = true;
    locationAllowed().then(async (ok) => {
      if (!alive) return;
      if (ok && !saved) {
        setBusy(true);
        const found = await quietDeviceLocation();
        if (!alive) return;
        setBusy(false);
        if (found) setPlace(found);
      }
      setAllowed(ok);
    });
    return () => { alive = false; };
  }, []);

  const allow = async () => {
    setBusy(true);
    setError("");
    try {
      const found = await askDeviceLocation();
      setPlace((current) => current || found);
      setAllowed(true);
    } catch (problem) {
      setError(t(lang(), `appLocation_${problem?.message || "unavailable"}`));
    } finally {
      setBusy(false);
    }
  };

  const ready = Boolean(allowed && place);
  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    let stop = null;
    reading.current = false;
    const timer = setTimeout(() => { if (alive && !reading.current) setNoCompass(true); }, COMPASS_WAIT_MS);
    watchHeading((value, level) => {
      if (!alive) return;
      reading.current = true;
      setNoCompass(false);
      setHeading((previous) => smoothHeading(previous, value));
      setAccuracy(level);
    }).then((unsubscribe) => {
      if (!alive) { unsubscribe?.(); return; }
      stop = unsubscribe;
      if (!unsubscribe) setNoCompass(true);
    });
    return () => { alive = false; clearTimeout(timer); stop?.(); };
  }, [ready]);

  const bearing = place ? qiblaBearing(place.latitude, place.longitude) : null;
  const live = ready && heading !== null && !noCompass;
  const turn = live ? qiblaTurn(bearing, heading) : null;
  const facing = live && facingQibla(turn);
  useEffect(() => { if (facing) feedback("success"); }, [facing]);

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.screen, { paddingTop: insets.top + 12 }]}>
        <Row style={styles.top}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t(lang(), "qiblaClose")} style={styles.close}>
            <X size={20} color={colors.ink} />
          </Pressable>
          <Txt weight={700} style={styles.title} accessibilityRole="header">{t(lang(), "qiblaTitle")}</Txt>
        </Row>
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          {!ready ? (
            <View style={styles.need}>
              <Txt align="center" color={colors.muted}>{t(lang(), "qiblaNeed")}</Txt>
              {allowed === null || (busy && allowed) ? (
                <Row style={{ gap: 8, justifyContent: "center" }}>
                  <ActivityIndicator color={colors.indigo} />
                  <Txt color={colors.muted}>{t(lang(), "qiblaLocating")}</Txt>
                </Row>
              ) : (
                <Button label={busy ? t(lang(), "qiblaLocating") : t(lang(), "qiblaAllow")} onPress={allow} busy={busy} icon={<LocateFixed size={18} color={colors.dawnInk} />} />
              )}
              {!!error && <Txt align="center" color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt>}
            </View>
          ) : (
            <>
              <Dial heading={live ? heading : 0} bearing={bearing} facing={facing} />
              <View style={styles.readout} accessibilityLiveRegion="polite">
                {live ? (
                  <Txt weight={700} align="center" style={styles.turn} color={facing ? colors.green : colors.ink}>
                    {facing ? t(lang(), "qiblaFacing") : t(lang(), turn > 0 ? "qiblaTurnRight" : "qiblaTurnLeft", { degrees: Math.round(Math.abs(turn)) })}
                  </Txt>
                ) : null}
                <Txt align="center">{t(lang(), "qiblaBearing", { degrees: Math.round(bearing) })}</Txt>
                <Txt align="center" size="meta" color={colors.muted}>{t(lang(), "qiblaDistance", { km: Math.round(distanceToKaaba(place.latitude, place.longitude)) })}</Txt>
              </View>
              {noCompass ? (
                <Txt align="center" color={colors.muted}>{t(lang(), "qiblaNoCompass")}</Txt>
              ) : (
                <>
                  {live && accuracy < 2 && <Txt align="center" color={colors.goldText}>{t(lang(), "qiblaCalibrate")}</Txt>}
                  <Txt align="center" size="meta" color={colors.muted}>{t(lang(), "qiblaTip")}</Txt>
                </>
              )}
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

// The dial turns against the phone, so north and the Kaaba stay where they
// are in the world; the fixed indigo pointer at the top is where the phone
// points. Facing the qibla, the ring turns green.
function Dial({ heading, bearing, facing }) {
  const kaaba = onDial(bearing, RING - 22);
  const north = onDial(0, RING - 22);
  const ticks = Array.from({ length: 36 }, (_, index) => index * 10);
  return (
    <View style={styles.dial} accessible accessibilityLabel={t(lang(), "qiblaBearing", { degrees: Math.round(bearing) })}>
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <Circle cx={CENTER} cy={CENTER} r={RING} stroke={facing ? colors.green : colors.hairline} strokeWidth={facing ? 4 : 2} fill={colors.surface} />
        <G transform={`rotate(${-heading} ${CENTER} ${CENTER})`}>
          {ticks.map((angle) => {
            const outer = onDial(angle, RING - 4);
            const inner = onDial(angle, RING - (angle % 90 === 0 ? 14 : 9));
            return <Line key={angle} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} stroke={colors.muted} strokeWidth={angle % 90 === 0 ? 2 : 1} />;
          })}
          <SvgText x={north.x} y={north.y + 6} fontSize={16} fontWeight="700" fill={colors.ink} textAnchor="middle">{t(lang(), "qiblaNorth")}</SvgText>
          <Line x1={CENTER} y1={CENTER} x2={kaaba.x} y2={kaaba.y} stroke={colors.gold} strokeWidth={3} strokeLinecap="round" />
          <G transform={`rotate(${bearing} ${kaaba.x} ${kaaba.y})`}>
            <Rect x={kaaba.x - 11} y={kaaba.y - 11} width={22} height={22} rx={3} fill={colors.dawnInk} stroke={colors.gold} strokeWidth={1.5} />
            <Rect x={kaaba.x - 11} y={kaaba.y - 5} width={22} height={4} fill={colors.gold} />
          </G>
        </G>
        <Path d={`M ${CENTER} 4 L ${CENTER - 9} 20 L ${CENTER + 9} 20 Z`} fill={colors.indigo} />
        <Circle cx={CENTER} cy={CENTER} r={5} fill={colors.indigo} />
      </Svg>
    </View>
  );
}

const styles = styleSheet(() => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  top: { gap: 8, paddingHorizontal: 16 },
  close: { width: 48, height: 48, borderRadius: radius.control, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 17, lineHeight: 24 },
  body: { paddingHorizontal: 24, paddingTop: 16, gap: 16, alignItems: "stretch" },
  need: { gap: 16, paddingTop: 48 },
  dial: { alignSelf: "center" },
  readout: { gap: 4 },
  turn: { fontSize: 22, lineHeight: 32 },
}));
