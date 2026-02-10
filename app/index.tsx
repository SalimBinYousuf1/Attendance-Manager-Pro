import React from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
  StatusBar,
  Image,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  FadeInDown,
  FadeInUp,
} from "react-native-reanimated";
import Colors from "@/constants/colors";

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const webBottomInset = Platform.OS === "web" ? 34 : 0;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <LinearGradient
        colors={["#0a4c4c", "#0d6e6e", "#11998e"]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />
      <View
        style={[
          styles.content,
          {
            paddingTop: insets.top + webTopInset + 40,
            paddingBottom: insets.bottom + webBottomInset + 12,
          },
        ]}
      >
        <Animated.View
          entering={Platform.OS !== "web" ? FadeInUp.delay(200).duration(600) : undefined}
          style={styles.headerSection}
        >
          <View style={styles.logoContainer}>
            <Image
              source={require("@/assets/images/icon.png")}
              style={styles.logoImage}
            />
          </View>
          <Text style={styles.appTitle}>PresentMe</Text>
          <Text style={styles.appSubtitle}>
            GPS-verified attendance tracking for classrooms
          </Text>
        </Animated.View>

        <Animated.View
          entering={Platform.OS !== "web" ? FadeInDown.delay(400).duration(600) : undefined}
          style={styles.buttonSection}
        >
          <Pressable
            style={({ pressed }) => [
              styles.roleButton,
              styles.teacherButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={() => router.push("/teacher")}
          >
            <View style={styles.roleIconWrap}>
              <Ionicons name="school" size={28} color={Colors.light.primary} />
            </View>
            <View style={styles.roleTextWrap}>
              <Text style={styles.roleTitle}>Teacher</Text>
              <Text style={styles.roleDesc}>
                Create sessions, manage attendance
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#9ca3af" />
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.roleButton,
              styles.studentButton,
              pressed && styles.buttonPressed,
            ]}
            onPress={() => router.push("/student")}
          >
            <View style={[styles.roleIconWrap, styles.studentIconWrap]}>
              <Ionicons name="person" size={28} color="#ff6b35" />
            </View>
            <View style={styles.roleTextWrap}>
              <Text style={styles.roleTitle}>Student</Text>
              <Text style={styles.roleDesc}>
                Mark your attendance with GPS
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#9ca3af" />
          </Pressable>
        </Animated.View>

        <Animated.View
          entering={Platform.OS !== "web" ? FadeInDown.delay(600).duration(600) : undefined}
          style={styles.footerWrap}
        >
          <Text style={styles.footerText}>
            Location verification ensures authentic attendance
          </Text>
          <Text style={styles.creditText}>
            Made with {"\u2764\uFE0F"} by Salim Bin Yousuf
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 24,
  },
  headerSection: {
    alignItems: "center",
    gap: 16,
  },
  logoContainer: {
    width: 96,
    height: 96,
    borderRadius: 24,
    overflow: "hidden",
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  logoImage: {
    width: 96,
    height: 96,
  },
  appTitle: {
    fontSize: 34,
    fontFamily: "Inter_700Bold",
    color: "#ffffff",
    textAlign: "center",
  },
  appSubtitle: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 280,
  },
  buttonSection: {
    gap: 16,
  },
  roleButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderRadius: 16,
    padding: 20,
    gap: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  teacherButton: {},
  studentButton: {},
  buttonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  roleIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: Colors.light.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  studentIconWrap: {
    backgroundColor: "#fff3ec",
  },
  roleTextWrap: {
    flex: 1,
    gap: 4,
  },
  roleTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
  },
  roleDesc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  footerWrap: {
    alignItems: "center",
    gap: 6,
  },
  footerText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "rgba(255,255,255,0.6)",
    textAlign: "center",
  },
  creditText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: "rgba(255,255,255,0.5)",
    textAlign: "center",
  },
});
