import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  Alert,
  Platform,
  ActivityIndicator,
  StatusBar,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";
import { fetch } from "expo/fetch";

export default function TeacherLoginScreen() {
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(true);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricType, setBiometricType] = useState("");

  useEffect(() => {
    checkPin();
    checkBiometric();
  }, []);

  async function checkBiometric() {
    if (Platform.OS === "web") return;
    try {
      const LocalAuth = require("expo-local-authentication");
      const hasHardware = await LocalAuth.hasHardwareAsync();
      if (!hasHardware) return;

      const isEnrolled = await LocalAuth.isEnrolledAsync();
      if (!isEnrolled) return;

      const types = await LocalAuth.supportedAuthenticationTypesAsync();
      setBiometricAvailable(true);

      if (types.includes(LocalAuth.AuthenticationType.FACIAL_RECOGNITION)) {
        setBiometricType("Face ID");
      } else if (types.includes(LocalAuth.AuthenticationType.FINGERPRINT)) {
        setBiometricType("Fingerprint");
      } else {
        setBiometricType("Biometric");
      }
    } catch {}
  }

  async function checkPin() {
    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/teacher/has-pin", baseUrl);
      const res = await fetch(url.toString());
      const data = await res.json();
      setHasPin(data.hasPin);
    } catch {
      setHasPin(false);
    } finally {
      setChecking(false);
    }
  }

  async function handleBiometricAuth() {
    if (Platform.OS === "web") return;
    try {
      const LocalAuth = require("expo-local-authentication");
      const result = await LocalAuth.authenticateAsync({
        promptMessage: "Authenticate to access teacher controls",
        cancelLabel: "Use PIN",
        disableDeviceFallback: false,
      });

      if (result.success) {
        router.replace("/teacher-setup");
      }
    } catch {
      Alert.alert("Error", "Biometric authentication failed");
    }
  }

  async function handleSubmit() {
    if (pin.length < 4) {
      Alert.alert("Error", "PIN must be at least 4 digits");
      return;
    }
    setLoading(true);
    try {
      if (!hasPin) {
        await apiRequest("POST", "/api/teacher/pin", { pin });
        router.replace("/teacher-setup");
      } else {
        const res = await apiRequest("POST", "/api/teacher/verify", { pin });
        const data = await res.json();
        if (data.verified) {
          router.replace("/teacher-setup");
        } else {
          Alert.alert("Error", "Incorrect PIN. Try again.");
          setPin("");
        }
      }
    } catch (err: any) {
      Alert.alert("Error", err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
        <ActivityIndicator size="large" color={Colors.light.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
      <StatusBar barStyle="dark-content" />
      <Pressable style={styles.backButton} onPress={() => router.back()}>
        <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
      </Pressable>

      <View style={styles.content}>
        <View style={styles.lockIcon}>
          <Ionicons name="lock-closed" size={36} color={Colors.light.primary} />
        </View>
        <Text style={styles.title}>
          {hasPin ? "Enter Teacher PIN" : "Set Teacher PIN"}
        </Text>
        <Text style={styles.subtitle}>
          {hasPin
            ? "Enter your PIN to access teacher controls"
            : "Create a 4+ digit PIN to protect teacher access"}
        </Text>

        {hasPin && biometricAvailable && (
          <Pressable
            style={({ pressed }) => [
              styles.biometricButton,
              pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
            ]}
            onPress={handleBiometricAuth}
          >
            <Ionicons
              name={biometricType === "Face ID" ? "scan" : "finger-print"}
              size={28}
              color={Colors.light.primary}
            />
            <Text style={styles.biometricText}>Use {biometricType}</Text>
          </Pressable>
        )}

        {hasPin && biometricAvailable && (
          <View style={styles.orDivider}>
            <View style={styles.orLine} />
            <Text style={styles.orText}>OR</Text>
            <View style={styles.orLine} />
          </View>
        )}

        <TextInput
          style={styles.pinInput}
          value={pin}
          onChangeText={setPin}
          placeholder="Enter PIN"
          placeholderTextColor="#9ca3af"
          keyboardType="number-pad"
          secureTextEntry
          maxLength={8}
          autoFocus={!biometricAvailable}
        />

        <Pressable
          style={({ pressed }) => [
            styles.submitButton,
            pressed && styles.buttonPressed,
            loading && styles.buttonDisabled,
          ]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>
              {hasPin ? "Verify" : "Set PIN"}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  backButton: {
    marginLeft: 16,
    marginTop: 12,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    marginTop: -60,
  },
  lockIcon: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: Colors.light.primaryLight,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.light.text,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    marginBottom: 28,
    lineHeight: 20,
  },
  biometricButton: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: Colors.light.primaryLight,
    borderRadius: 14,
    paddingVertical: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: Colors.light.primary,
  },
  biometricText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.primary,
  },
  orDivider: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    marginBottom: 16,
    gap: 12,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.light.border,
  },
  orText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.textSecondary,
  },
  pinInput: {
    width: "100%",
    height: 56,
    backgroundColor: Colors.light.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    paddingHorizontal: 20,
    fontSize: 24,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
    letterSpacing: 8,
    color: Colors.light.text,
    marginBottom: 20,
  },
  submitButton: {
    width: "100%",
    height: 52,
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  submitText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#ffffff",
  },
});
