import { ImageBackground, View } from "react-native";
import { StyleSheet, useUnistyles } from "react-native-unistyles";

/** The cotton tile, a seamless texture from scripts/paper-textures.py. */
const cotton = require("../../assets/paper-cotton.png");

/** The paper texture of the ticket and the punch card: a tile repeated and
 * tinted by mode, clipped to the paper's corners. */
export function Grain({ radius, flatBottom = false, flatTop = false }: { radius: number; flatBottom?: boolean; flatTop?: boolean }) {
  const { theme } = useUnistyles();
  return <View pointerEvents="none" style={[styles.grain, { borderRadius: radius }, flatBottom && styles.flatBottom, flatTop && styles.flatTop]}>
    <ImageBackground source={cotton} resizeMode="repeat" style={styles.fill}
      imageStyle={{ tintColor: theme.ui.color.grain }} />
  </View>;
}

const styles = StyleSheet.create({
  grain: { ...StyleSheet.absoluteFillObject, borderCurve: "continuous", overflow: "hidden" },
  flatBottom: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  flatTop: { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  fill: { flex: 1 },
});
