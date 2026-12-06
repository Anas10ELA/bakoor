import { View } from "react-native";
import { taskLook } from "./day/Timeline";
import { colors } from "./theme";
import { styleSheet } from "./lang";

// The time reservoir: a tall track that drains as the block runs, the
// block's icon under it (shared with focus mode).
export default function Reservoir({ block, fraction, moving, done = false, label, height = 280 }) {
  const { Icon, color } = taskLook(block.icon, block.kind);
  return (
    <View style={[styles.reservoir, { minHeight: height }]} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }} accessibilityLabel={`${block.title}: ${label}`}>
      <View style={styles.reservoirTrack}>
        <View style={[styles.reservoirFill, { height: `${fraction * 100}%`, backgroundColor: color }]} />
        {moving && <View style={[styles.reservoirEdge, { top: `${(1 - fraction) * 100}%` }]} />}
      </View>
      <View style={styles.reservoirIcon}><Icon size={23} color={done ? colors.muted : color} /></View>
    </View>
  );
}

const styles = styleSheet(() => ({
  reservoir: { width: 28, minHeight: 280 },
  reservoirTrack: { position: "absolute", top: 0, bottom: 40, left: 2, width: 24, borderRadius: 3, backgroundColor: colors.rail, overflow: "visible" },
  reservoirFill: { position: "absolute", bottom: 0, left: 0, right: 0, borderRadius: 3 },
  reservoirEdge: { position: "absolute", left: -2, right: -2, height: 2, marginTop: -1, backgroundColor: colors.ink },
  reservoirIcon: { position: "absolute", bottom: 0, width: 28, height: 28, alignItems: "center", justifyContent: "center" },
}));
