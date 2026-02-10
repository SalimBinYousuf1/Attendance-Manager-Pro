import React, { useState, useEffect, useRef } from "react";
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
  Modal,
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
  
  const locationInterval = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    checkLocationPermission();
    getDeviceId().then(setDeviceId);
    
    // Auto-refresh location every 10 seconds
    locationInterval.current = setInterval(() => {
      if (locationGranted) {
        getCurrentLocation(true);
      }
    }, 10000);

    return () => {
      if (locationInterval.current) {
        clearInterval(locationInterval.current);
      }
    };
  }, [locationGranted]);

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
            timeout: 5000,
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

  async function getCurrentLocation(isAutoRefresh = false) {
    if (!isAutoRefresh) setLocationLoading(true);
    try {
      if (Platform.OS === "web") {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 5000,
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
      if (!isAutoRefresh) {
        Alert.alert("Error", "Could not get your location. Please ensure GPS is enabled.");
      }
    } finally {
      if (!isAutoRefresh) setLocationLoading(false);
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
      Alert.alert("Error", "Location not available. Please wait for GPS to detect your position.");
      getCurrentLocation();
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest("POST", "/api/attendance", {
        sessionId: selectedSession.id,
        rollNumber: rollNumber.trim().toUpperCase(),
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
            <Ionicons name="checkmark-circle" size={80} color={Colors.light.success} />
          </View>
          <Text style={styles.successTitle}>Attendance Marked!</Text>
          <Text style={styles.successDesc}>
            Your attendance for {selectedSession?.className} has been successfully recorded.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.doneButton,
              pressed && { opacity: 0.9 },
            ]}
            onPress={() => router.replace("/")}
          >
            <Text style={styles.doneButtonText}>Back to Home</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Mark Attendance</Text>
        <View style={{ width: 44 }} />
      </View>

      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={
          <View style={styles.form}>
            <Text style={styles.label}>SELECT CLASS</Text>
            {loadingSessions ? (
              <ActivityIndicator color={Colors.light.primary} style={{ marginVertical: 20 }} />
            ) : sessions.length === 0 ? (
              <View style={styles.emptySessions}>
                <Ionicons name="calendar-outline" size={40} color="#d1d5db" />
                <Text style={styles.emptyText}>No active sessions found</Text>
                <Pressable style={styles.refreshBtn} onPress={loadSessions}>
                  <Text style={styles.refreshBtnText}>Refresh</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            style={[
              styles.sessionItem,
              selectedSession?.id === item.id && styles.selectedSession,
            ]}
            onPress={() => setSelectedSession(item)}
          >
            <View style={styles.sessionInfo}>
              <Text style={styles.sessionClass}>{item.className}</Text>
              <Text style={styles.sessionTopic}>{item.topicName}</Text>
              <Text style={styles.sessionTeacher}>By: {item.teacherName}</Text>
            </View>
            {selectedSession?.id === item.id && (
              <Ionicons name="checkmark-circle" size={24} color={Colors.light.primary} />
            )}
          </Pressable>
        )}
        ListFooterComponent={
          sessions.length > 0 ? (
            <View style={styles.footer}>
              <Text style={styles.label}>ROLL NUMBER</Text>
              <TextInput
                style={styles.input}
                value={rollNumber}
                onChangeText={setRollNumber}
                placeholder="Enter your roll number"
                placeholderTextColor="#9ca3af"
                autoCapitalize="characters"
              />

              <View style={styles.locationStatus}>
                <Ionicons 
                  name="location" 
                  size={16} 
                  color={latitude ? Colors.light.success : Colors.light.warning} 
                />
                <Text style={[
                  styles.locationStatusText,
                  { color: latitude ? Colors.light.success : Colors.light.warning }
                ]}>
                  {latitude ? "Location Detected (Auto-refreshing)" : "Detecting Location..."}
                </Text>
                {locationLoading && <ActivityIndicator size="small" color={Colors.light.primary} style={{marginLeft: 8}} />}
              </View>

              <Pressable
                style={({ pressed }) => [
                  styles.submitButton,
                  pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                  (submitting || !selectedSession || !rollNumber) && styles.disabledButton,
                ]}
                onPress={handleSubmit}
                disabled={submitting || !selectedSession || !rollNumber}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>Submit Attendance</Text>
                )}
              </Pressable>
            </View>
          ) : null
        }
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + webBottomInset + 20 },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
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
  listContent: {
    paddingHorizontal: 20,
  },
  form: {
    marginTop: 20,
  },
  label: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 12,
  },
  sessionItem: {
    backgroundColor: Colors.light.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "transparent",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  selectedSession: {
    borderColor: Colors.light.primary,
    backgroundColor: Colors.light.primaryLight,
  },
  sessionInfo: {
    flex: 1,
  },
  sessionClass: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
  },
  sessionTopic: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  sessionTeacher: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.primary,
    marginTop: 4,
  },
  emptySessions: {
    alignItems: "center",
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    marginTop: 10,
  },
  refreshBtn: {
    marginTop: 15,
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.light.primaryLight,
  },
  refreshBtnText: {
    color: Colors.light.primary,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  footer: {
    marginTop: 20,
  },
  input: {
    backgroundColor: Colors.light.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
    marginBottom: 16,
  },
  locationStatus: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 24,
    backgroundColor: "#fff",
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#f3f4f6",
  },
  locationStatusText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    marginLeft: 6,
  },
  submitButton: {
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  disabledButton: {
    backgroundColor: "#d1d5db",
    shadowOpacity: 0,
    elevation: 0,
  },
  submitButtonText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  permissionScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
  },
  permIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#f3f4f6",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 24,
  },
  permTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: Colors.light.text,
    marginBottom: 12,
    textAlign: "center",
  },
  permDesc: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 32,
  },
  permButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.light.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    gap: 10,
  },
  permButtonText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  permHint: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    fontStyle: "italic",
  },
  successScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
  },
  successIcon: {
    marginBottom: 24,
  },
  successTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.light.text,
    marginBottom: 12,
    textAlign: "center",
  },
  successDesc: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    lineHeight: 24,
    marginBottom: 40,
  },
  doneButton: {
    backgroundColor: Colors.light.primary,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  doneButtonText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
});
