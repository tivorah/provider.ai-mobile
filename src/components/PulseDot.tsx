import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";

/** A solid dot with an expanding halo — used for "live" states (clocked in, recording). */
export function PulseDot({ color, size = 8, active = true }: { color: string; size?: number; active?: boolean }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) { pulse.stopAnimation(); pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1200, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);
  return <View style={{ width: size, height: size }}>
    <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size, backgroundColor: color, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }]} />
    <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />
  </View>;
}
