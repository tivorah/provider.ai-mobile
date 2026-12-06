import { useRef, type ReactNode } from "react";
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
type Props = Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children: ReactNode; scaleTo?: number };

/** A Pressable that springs down slightly while pressed. */
export function Pressy({ style, children, scaleTo = 0.97, onPressIn, onPressOut, disabled, ...rest }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const spring = (toValue: number) => Animated.spring(scale, { toValue, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return <AnimatedPressable
    {...rest}
    disabled={disabled}
    onPressIn={(event) => { if (!disabled) spring(scaleTo); onPressIn?.(event); }}
    onPressOut={(event) => { spring(1); onPressOut?.(event); }}
    style={[style, { transform: [{ scale }] }]}
  >
    {children}
  </AnimatedPressable>;
}
