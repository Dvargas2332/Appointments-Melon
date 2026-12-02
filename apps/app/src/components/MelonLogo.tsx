import React from "react";
import { View, StyleSheet } from "react-native";

export function MelonLogo({ size = 64 }: { size?: number }) {
  const rind = size;
  const flesh = size * 0.8;
  const seed = Math.max(3, size * 0.06);
  const rindBorder = Math.max(1, size * 0.04);
  const fleshBorder = Math.max(1, size * 0.026);
  const stripe = Math.max(1, size * 0.022);
  return (
    <View
      style={[
        styles.shell,
        { width: rind, height: rind, borderRadius: rind / 2, borderWidth: rindBorder },
      ]}
    >
      <View style={[styles.leaf, { width: size * 0.22, height: size * 0.22, borderRadius: size * 0.08 }]} />
      <View style={[styles.stem, { width: size * 0.08, height: size * 0.18, borderRadius: size * 0.04 }]} />
      <View
        style={[
          styles.flesh,
          { width: flesh, height: flesh, borderRadius: flesh / 2, borderWidth: fleshBorder },
        ]}
      >
        <View style={[styles.stripeVertical, { width: stripe }]} />
        <View style={[styles.stripeHorizontal, { height: stripe }]} />
        <View style={[styles.stripeDiagA, { height: stripe }]} />
        <View style={[styles.stripeDiagB, { height: stripe }]} />
        <View style={[styles.seed, { width: seed, height: seed, borderRadius: seed / 2, top: "28%", left: "33%" }]} />
        <View style={[styles.seed, { width: seed, height: seed, borderRadius: seed / 2, top: "49%", left: "54%" }]} />
        <View style={[styles.seed, { width: seed, height: seed, borderRadius: seed / 2, top: "58%", left: "30%" }]} />
      </View>
    </View>
  );
}

// Aspecto original del logo: corteza verde clara con borde suave,
// pulpa verde pálida y semillas del mismo verde de la corteza.
const styles = StyleSheet.create({
  shell: {
    backgroundColor: "#9DD6AD",
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  leaf: {
    position: "absolute",
    top: "-4%",
    right: "18%",
    backgroundColor: "#5FA874",
    transform: [{ rotate: "-28deg" }],
    zIndex: 3,
  },
  stem: {
    position: "absolute",
    top: "4%",
    backgroundColor: "#5B7A62",
    zIndex: 2,
  },
  flesh: {
    backgroundColor: "#C6E9D3",
    borderColor: "#7FC79A",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  stripeVertical: {
    position: "absolute",
    top: "8%",
    bottom: "8%",
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  stripeHorizontal: {
    position: "absolute",
    left: "8%",
    right: "8%",
    backgroundColor: "rgba(255,255,255,0.55)",
  },
  stripeDiagA: {
    position: "absolute",
    width: "140%",
    backgroundColor: "rgba(255,255,255,0.45)",
    transform: [{ rotate: "45deg" }],
  },
  stripeDiagB: {
    position: "absolute",
    width: "140%",
    backgroundColor: "rgba(255,255,255,0.45)",
    transform: [{ rotate: "-45deg" }],
  },
  seed: {
    position: "absolute",
    backgroundColor: "#4E9E6E",
    opacity: 0.9,
  },
});
