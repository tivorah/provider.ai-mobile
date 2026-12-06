import { useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius, shadow, space } from "../theme";

/** A grey placeholder with a light band sweeping across it. */
export function Skeleton({ width = "100%", height = 14, rounded = radius.sm, style }: { width?: DimensionValue; height?: number; rounded?: number; style?: StyleProp<ViewStyle> }) {
  const [layoutWidth, setLayoutWidth] = useState(0);
  const sweep = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1150, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [sweep]);
  const band = Math.max(40, layoutWidth * 0.45);
  return <View onLayout={(event) => setLayoutWidth(event.nativeEvent.layout.width)} style={[{ width, height, borderRadius: rounded, backgroundColor: colors.skeleton, overflow: "hidden" }, style]}>
    {layoutWidth ? <Animated.View style={[styles.band, { width: band, transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-band, layoutWidth + band] }) }, { skewX: "-18deg" }] }]} /> : null}
  </View>;
}

export function CardSkeleton({ lines = 2 }: { lines?: number }) {
  return <View style={styles.card} accessibilityLabel="Loading" accessible>
    <View style={styles.row}>
      <Skeleton width={52} height={58} rounded={radius.md} />
      <View style={styles.fill}>
        <Skeleton width="38%" height={11} />
        <Skeleton width="72%" height={17} />
        {Array.from({ length: lines - 1 }, (_, line) => <Skeleton key={line} width={`${55 - line * 12}%`} height={11} />)}
      </View>
    </View>
  </View>;
}

export function ListSkeleton({ count = 4, lines }: { count?: number; lines?: number }) {
  return <View style={styles.list}>{Array.from({ length: count }, (_, index) => <CardSkeleton key={index} lines={lines} />)}</View>;
}

const styles = StyleSheet.create({
  band: { position: "absolute", top: 0, bottom: 0, backgroundColor: "rgba(255,255,255,0.55)" },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, ...shadow },
  row: { flexDirection: "row", gap: space.md, alignItems: "center" }, fill: { flex: 1, gap: 9 },
  list: { gap: space.md },
});
