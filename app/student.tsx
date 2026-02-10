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
  FlatList,
  StatusBar,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";
import { fetch } from "expo/fetch";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Session } from "@shared/schema";

const DEVICE_ID_KEY = "@presentme_device_id";

async function getDeviceId(): Promise<string> {
  try {
    if (Platform.OS !== "web") {
      const Application = require("expo-application");
      if (Platform.OS === "android") {
        const androidId = Application.getAndroidId();
        if (androidId) return `android_${androidId}`;
      }
    }
  } catch {}

  try {
    const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (stored) return stored;
  } catch {}

  const newId = `dev_${Date.now().toString()}_${Math.random().toString(36).substr(2, 9)}`;
  try {
    await AsyncStorage.setItem(DEVICE_ID_KEY, newId);
  } catch {}
  return newId;
}

export default function StudentScreen() {
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const webBottomInset = Platform.OS === "web" ? 34 : 0;

  const [locationGranted, setLocationGranted] = useState<boolean | null>(null);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [rollNumber, setRollNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [deviceId, setDeviceId] = useState("");

  useEffect(() => {
    checkLocationPermission();
    getDeviceId().then(setDeviceId);
  }, []);

  async function checkLocationPermission() {
    if (Platform.OS === "web") {
      try {
        const result = await navigator.permissions.query({ name: "geolocation" as PermissionName });
        if (result.state === "granted") {
          setLocationGranted(true);
          getCurrentLocation();
          loadSessions();
        } else if (result.state === "denied") {
          setLocationGranted(false);
          setCanAskAgain(false);
        } else {
          setLocationGranted(null);
        }
      } catch {
        setLocationGranted(null);
      }
      return;
    }

    const { status, canAskAgain: canAsk } = await Location.getForegroundPermissionsAsync();
    if (status === "granted") {
      setLocationGranted(true);
      getCurrentLocation();
      loadSessions();
    } else {
      setLocationGranted(false);
      setCanAskAgain(canAsk);
    }
  }

  async function requestLocationPermission() {
    if (Platform.OS === "web") {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
          });
        });
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
        setLocationGranted(true);
        loadSessions();
      } catch {
        setLocationGranted(false);
        Alert.alert("Permission Denied", "Location is required to mark attendance. Please enable it in browser settings.");
      }
      return;
    }

    const { status, canAskAgain: canAsk } = await Location.requestForegroundPermissionsAsync();
    if (status === "granted") {
      setLocationGranted(true);
      getCurrentLocation();
      loadSessions();
    } else {
      setLocationGranted(false);
      setCanAskAgain(canAsk);
      Alert.alert("Permission Denied", "Location permission is required to prevent fake attendance.");
    }
  }

  async function getCurrentLocation() {
    setLocationLoading(true);
    try {
      if (Platform.OS === "web") {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
          });
        });
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
      } else {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        setLatitude(loc.coords.latitude);
        setLongitude(loc.coords.longitude);
      }
    } catch {
      Alert.alert("Error", "Could not get your location. Please try again.");
    } finally {
      setLocationLoading(false);
    }
  }

  async function loadSessions() {
    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/sessions/active", baseUrl);
      const res = await fetch(url.toString());
      const data = await res.json();
      setSessions(data);
    } catch {
      Alert.alert("Error", "Failed to load active sessions");
    } finally {
      setLoadingSessions(false);
    }
  }

  async function handleSubmit() {
    if (!selectedSession) {
      Alert.alert("Error", "Please select a class session");
      return;
    }
    if (!rollNumber.trim()) {
      Alert.alert("Error", "Please enter your roll number");
      return;
    }
    if (latitude == null || longitude == null) {
      Alert.alert("Error", "Location not available. Please wait for GPS.");
      getCurrentLocation();
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("POST", "/api/attendance", {
        sessionId: selectedSession.id,
        rollNumber: rollNumber.trim(),
        deviceId,
        latitude,
        longitude,
      });
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setSubmitted(true);
    } catch (err: any) {
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      Alert.alert("Failed", err.message || "Could not submit attendance");
    } finally {
      setSubmitting(false);
    }
  }

  async function openSettings() {
    if (Platform.OS !== "web") {
      try {
        await Location.enableNetworkProviderAsync?.();
      } catch {}
      const Linking = require("expo-linking");
      Linking.openSettings();
    }
  }

  if (locationGranted === false) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
        <StatusBar barStyle="dark-content" />
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </Pressable>
        <View style={styles.permissionScreen}>
          <View style={styles.permIcon}>
            <Ionicons name="location" size={48} color={Colors.light.error} />
          </View>
          <Text style={styles.permTitle}>Location Required</Text>
          <Text style={styles.permDesc}>
            Your location is needed to verify you are physically present in the classroom. Without this, attendance cannot be marked.
          </Text>
          {canAskAgain ? (
            <Pressable
              style={({ pressed }) => [
                styles.permButton,
                pressed && { opacity: 0.9 },
              ]}
              onPress={requestLocationPermission}
            >
              <Ionicons name="location" size={20} color="#fff" />
              <Text style={styles.permButtonText}>Allow Location Access</Text>
            </Pressable>
          ) : Platform.OS !== "web" ? (
            <Pressable
              style={({ pressed }) => [
                styles.permButton,
                { backgroundColor: Colors.light.textSecondary },
                pressed && { opacity: 0.9 },
              ]}
              onPress={openSettings}
            >
              <Ionicons name="settings" size={20} color="#fff" />
              <Text style={styles.permButtonText}>Open Settings</Text>
            </Pressable>
          ) : (
            <Text style={styles.permHint}>
              Please enable location in your browser settings and reload
            </Text>
          )}
        </View>
      </View>
    );
  }

  if (locationGranted === null) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
        <StatusBar barStyle="dark-content" />
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </Pressable>
        <View style={styles.permissionScreen}>
          <View style={styles.permIcon}>
            <Ionicons name="location" size={48} color={Colors.light.primary} />
          </View>
          <Text style={styles.permTitle}>Enable Location</Text>
          <Text style={styles.permDesc}>
            To prevent fake attendance, we need to verify you are inside the classroom area. Please allow location access.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.permButton,
              pressed && { opacity: 0.9 },
            ]}
            onPress={requestLocationPermission}
          >
            <Ionicons name="location" size={20} color="#fff" />
            <Text style={styles.permButtonText}>Allow Location Access</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (submitted) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.successScreen}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark-circle" size={72} color={Colors.light.success} />
          </View>
          <Text style={styles.successTitle}>Attendance Marked!</Text>
          <Text style={styles.successDesc}>
            Roll Number {rollNumber.toUpperCase()} has been recorded for{" "}
            {selectedSession?.className} - {selectedSession?.topicName}
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.doneButton,
              pressed && { opacity: 0.9 },
            ]}
            onPress={() => router.replace("/")}
          >
            <Text style={styles.doneButtonText}>Done</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Mark Attendance</Text>
        <View style={{ width: 44 }} />
      </View>

      <View style={styles.gpsBar}>
        {locationLoading ? (
          <>
            <ActivityIndicator size="small" color={Colors.light.primary} />
            <Text style={styles.gpsText}>Getting GPS...</Text>
          </>
        ) : latitude != null ? (
          <>
            <Ionicons name="location" size={16} color={Colors.light.success} />
            <Text style={styles.gpsText}>GPS Active</Text>
          </>
        ) : (
          <>
            <Ionicons name="location-outline" size={16} color={Colors.light.error} />
            <Text style={[styles.gpsText, { color: Colors.light.error }]}>GPS Unavailable</Text>
            <Pressable onPress={getCurrentLocation}>
              <Ionicons name="refresh" size={16} color={Colors.light.primary} />
            </Pressable>
          </>
        )}
      </View>

      <FlatList
        data={[]}
        renderItem={null}
        ListHeaderComponent={
          <View>
            <Text style={styles.sectionLabel}>SELECT CLASS</Text>
            {loadingSessions ? (
              <ActivityIndicator
                color={Colors.light.primary}
                style={{ marginVertical: 20 }}
              />
            ) : sessions.length === 0 ? (
              <View style={styles.noSessions}>
                <Ionicons name="calendar-outline" size={32} color="#d1d5db" />
                <Text style={styles.noSessionsText}>
                  No active sessions right now. Ask your teacher to start one.
                </Text>
                <Pressable
                  style={styles.refreshSessions}
                  onPress={() => {
                    setLoadingSessions(true);
                    loadSessions();
                  }}
                >
                  <Ionicons name="refresh" size={18} color={Colors.light.primary} />
                  <Text style={styles.refreshText}>Refresh</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.sessionsList}>
                {sessions.map((session) => (
                  <Pressable
                    key={session.id}
                    style={[
                      styles.sessionOption,
                      selectedSession?.id === session.id && styles.sessionSelected,
                    ]}
                    onPress={() => {
                      setSelectedSession(session);
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }}
                  >
                    <View style={styles.sessionOptionInfo}>
                      <Text
                        style={[
                          styles.sessionOptionClass,
                          selectedSession?.id === session.id &&
                            styles.sessionOptionClassSelected,
                        ]}
                      >
                        {session.className}
                      </Text>
                      <Text style={styles.sessionOptionTopic}>
                        {session.topicName}
                      </Text>
                      <Text style={styles.sessionOptionTime}>
                        Until{" "}
                        {new Date(session.endTime).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </Text>
                    </View>
                    {selectedSession?.id === session.id ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={24}
                        color={Colors.light.primary}
                      />
                    ) : (
                      <Ionicons
                        name="ellipse-outline"
                        size={24}
                        color="#d1d5db"
                      />
                    )}
                  </Pressable>
                ))}
              </View>
            )}

            <Text style={styles.sectionLabel}>YOUR ROLL NUMBER</Text>
            <TextInput
              style={styles.rollInput}
              value={rollNumber}
              onChangeText={setRollNumber}
              placeholder="e.g., 101 or MED2024-101"
              placeholderTextColor="#9ca3af"
              autoCapitalize="characters"
              returnKeyType="done"
            />

            <View style={styles.deviceNotice}>
              <Ionicons name="shield-checkmark" size={14} color={Colors.light.primary} />
              <Text style={styles.deviceNoticeText}>
                One roll number per device per session
              </Text>
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.submitButton,
                pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                (submitting || !selectedSession || !rollNumber.trim()) && {
                  opacity: 0.6,
                },
              ]}
              onPress={handleSubmit}
              disabled={submitting || !selectedSession || !rollNumber.trim()}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={22} color="#fff" />
                  <Text style={styles.submitText}>Submit Attendance</Text>
                </>
              )}
            </Pressable>
          </View>
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + webBottomInset + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
      />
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
  },
  gpsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    backgroundColor: Colors.light.surface,
    marginHorizontal: 16,
    borderRadius: 10,
    marginBottom: 4,
  },
  gpsText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.light.success,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.textSecondary,
    letterSpacing: 0.5,
    marginTop: 20,
    marginBottom: 10,
  },
  noSessions: {
    alignItems: "center",
    paddingVertical: 30,
    gap: 10,
  },
  noSessionsText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    maxWidth: 260,
  },
  refreshSessions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.light.primaryLight,
    marginTop: 4,
  },
  refreshText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.primary,
  },
  sessionsList: {
    gap: 10,
  },
  sessionOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.light.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 2,
    borderColor: "transparent",
  },
  sessionSelected: {
    borderColor: Colors.light.primary,
    backgroundColor: Colors.light.primaryLight,
  },
  sessionOptionInfo: {
    flex: 1,
    gap: 3,
  },
  sessionOptionClass: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
  },
  sessionOptionClassSelected: {
    color: Colors.light.primary,
  },
  sessionOptionTopic: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  sessionOptionTime: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  rollInput: {
    backgroundColor: Colors.light.surface,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    paddingHorizontal: 18,
    paddingVertical: 16,
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
    textAlign: "center",
    letterSpacing: 2,
  },
  deviceNotice: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
  },
  deviceNoticeText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 24,
    gap: 8,
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  submitText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#ffffff",
  },
  permissionScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    marginTop: -60,
  },
  permIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#fef2f2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  permTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.light.text,
    marginBottom: 12,
  },
  permDesc: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 28,
  },
  permButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 28,
    gap: 8,
    width: "100%",
  },
  permButtonText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#ffffff",
  },
  permHint: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
  },
  successScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  successIcon: {
    marginBottom: 20,
  },
  successTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: Colors.light.success,
    marginBottom: 12,
  },
  successDesc: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 32,
  },
  doneButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 48,
  },
  doneButtonText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#ffffff",
  },
});
