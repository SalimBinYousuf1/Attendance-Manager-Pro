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
  ScrollView,
  StatusBar,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetch } from "expo/fetch";

export default function CreateSessionScreen() {
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const webBottomInset = Platform.OS === "web" ? 34 : 0;

  const [className, setClassName] = useState("");
  const [topicName, setTopicName] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  const [radiusMeters, setRadiusMeters] = useState("150");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  
  const [emailSuggestions, setEmailSuggestions] = useState<string[]>([]);
  const [allEmails, setAllEmails] = useState<string[]>([]);
  
  const locationInterval = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    fetchLocation();
    loadStoredData();
    loadAllEmails();
    
    // Auto-refresh location every 10 seconds
    locationInterval.current = setInterval(() => {
      fetchLocation(true);
    }, 10000);

    return () => {
      if (locationInterval.current) {
        clearInterval(locationInterval.current);
      }
    };
  }, []);

  async function loadAllEmails() {
    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/teacher/emails", baseUrl);
      const res = await fetch(url.toString());
      const data = await res.json();
      setAllEmails(data);
    } catch (err) {
      console.error("Failed to load emails", err);
    }
  }

  async function loadStoredData() {
    try {
      const email = await AsyncStorage.getItem("teacher_email");
      const name = await AsyncStorage.getItem("teacher_name");
      if (email) setTeacherEmail(email);
      if (name) setTeacherName(name);
    } catch {}
  }

  async function fetchLocation(isAutoRefresh = false) {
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
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          if (!isAutoRefresh) {
            Alert.alert("Permission Denied", "Location is required to set session area");
          }
          return;
        }
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        setLatitude(loc.coords.latitude);
        setLongitude(loc.coords.longitude);
      }
    } catch (err) {
      if (!isAutoRefresh) {
        Alert.alert("Error", "Could not get your location. Please ensure GPS is enabled.");
      }
    } finally {
      if (!isAutoRefresh) setLocationLoading(false);
    }
  }

  function handleEmailInputChange(text: string) {
    setTeacherEmail(text);
    if (text.length > 1) {
      const filtered = allEmails.filter(e => 
        e.toLowerCase().includes(text.toLowerCase()) && e.toLowerCase() !== text.toLowerCase()
      );
      setEmailSuggestions(filtered.slice(0, 3));
    } else {
      setEmailSuggestions([]);
    }
  }

  async function handleCreate() {
    if (!className.trim()) {
      Alert.alert("Error", "Please enter a class name");
      return;
    }
    if (!topicName.trim()) {
      Alert.alert("Error", "Please enter a topic name");
      return;
    }
    if (!teacherName.trim()) {
      Alert.alert("Error", "Please enter your name");
      return;
    }
    if (!teacherEmail.trim()) {
      Alert.alert("Error", "Please enter your email for receiving reports");
      return;
    }
    if (latitude == null || longitude == null) {
      Alert.alert("Error", "Location not available. Please wait for GPS to detect your position.");
      return;
    }

    const radius = parseInt(radiusMeters) || 150;
    const duration = parseInt(durationMinutes) || 60;
    const now = new Date();
    const endTime = new Date(now.getTime() + duration * 60000);

    setSubmitting(true);
    try {
      // Save for next time
      await AsyncStorage.setItem("teacher_email", teacherEmail.trim().toLowerCase());
      await AsyncStorage.setItem("teacher_name", teacherName.trim());

      await apiRequest("POST", "/api/sessions", {
        className: className.trim(),
        topicName: topicName.trim(),
        teacherName: teacherName.trim(),
        teacherEmail: teacherEmail.trim().toLowerCase(),
        latitude,
        longitude,
        radiusMeters: radius,
        startTime: now.toISOString(),
        endTime: endTime.toISOString(),
      });
      router.back();
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to create session");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="close" size={24} color={Colors.light.text} />
        </Pressable>
        <Text style={styles.headerTitle}>New Session</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + webBottomInset + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.sectionLabel}>YOUR NAME</Text>
        <TextInput
          style={styles.input}
          value={teacherName}
          onChangeText={setTeacherName}
          placeholder="e.g., Dr. Sharma"
          placeholderTextColor="#9ca3af"
          autoCapitalize="words"
        />

        <Text style={styles.sectionLabel}>YOUR EMAIL (for receiving reports)</Text>
        <TextInput
          style={styles.input}
          value={teacherEmail}
          onChangeText={handleEmailInputChange}
          placeholder="e.g., teacher@example.com"
          placeholderTextColor="#9ca3af"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        
        {emailSuggestions.length > 0 && (
          <View style={styles.suggestionsContainer}>
            {emailSuggestions.map((email, index) => (
              <Pressable 
                key={index} 
                style={styles.suggestionItem}
                onPress={() => {
                  setTeacherEmail(email);
                  setEmailSuggestions([]);
                }}
              >
                <Text style={styles.suggestionText}>{email}</Text>
              </Pressable>
            ))}
          </View>
        )}
        
        <Text style={styles.hint}>
          Attendance report will be auto-emailed here when session ends
        </Text>

        <Text style={styles.sectionLabel}>CLASS</Text>
        <TextInput
          style={styles.input}
          value={className}
          onChangeText={setClassName}
          placeholder="e.g., Anatomy, Physiology, Biochemistry"
          placeholderTextColor="#9ca3af"
          autoCapitalize="words"
        />

        <Text style={styles.sectionLabel}>TOPIC</Text>
        <TextInput
          style={styles.input}
          value={topicName}
          onChangeText={setTopicName}
          placeholder="e.g., Cardiovascular System"
          placeholderTextColor="#9ca3af"
        />

        <Text style={styles.sectionLabel}>ATTENDANCE RADIUS (meters)</Text>
        <TextInput
          style={styles.input}
          value={radiusMeters}
          onChangeText={setRadiusMeters}
          placeholder="150"
          placeholderTextColor="#9ca3af"
          keyboardType="number-pad"
        />
        <Text style={styles.hint}>
          Students must be within this distance to mark attendance
        </Text>

        <Text style={styles.sectionLabel}>DURATION (minutes)</Text>
        <TextInput
          style={styles.input}
          value={durationMinutes}
          onChangeText={setDurationMinutes}
          placeholder="60"
          placeholderTextColor="#9ca3af"
          keyboardType="number-pad"
        />

        <Text style={styles.sectionLabel}>YOUR LOCATION (Auto-refreshing)</Text>
        <View style={styles.locationCard}>
          {locationLoading && latitude == null ? (
            <View style={styles.locationLoading}>
              <ActivityIndicator color={Colors.light.primary} />
              <Text style={styles.locationLoadingText}>Detecting GPS location...</Text>
            </View>
          ) : latitude != null && longitude != null ? (
            <View style={styles.locationInfo}>
              <View style={styles.locationRow}>
                <Ionicons name="location" size={18} color={Colors.light.success} />
                <Text style={styles.locationText}>
                  {latitude.toFixed(6)}, {longitude.toFixed(6)}
                </Text>
                {locationLoading && <ActivityIndicator size="small" color={Colors.light.primary} style={{marginLeft: 8}} />}
              </View>
              <Pressable style={styles.refreshBtn} onPress={() => fetchLocation()}>
                <Ionicons name="refresh" size={18} color={Colors.light.primary} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.locationInfo}>
              <Text style={styles.locationError}>Waiting for GPS signal...</Text>
              <Pressable style={styles.refreshBtn} onPress={() => fetchLocation()}>
                <Ionicons name="refresh" size={18} color={Colors.light.primary} />
              </Pressable>
            </View>
          )}
        </View>

        <Pressable
          style={({ pressed }) => [
            styles.createButton,
            pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
            submitting && { opacity: 0.7 },
          ]}
          onPress={handleCreate}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="add-circle" size={22} color="#ffffff" />
              <Text style={styles.createButtonText}>Start Session</Text>
            </>
          )}
        </Pressable>
      </ScrollView>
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
  scroll: {
    flex: 1,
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
    marginBottom: 8,
  },
  input: {
    backgroundColor: Colors.light.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: Colors.light.text,
  },
  hint: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    marginTop: 6,
  },
  locationCard: {
    backgroundColor: Colors.light.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    padding: 16,
  },
  locationLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  locationLoadingText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  locationInfo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  locationText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.text,
  },
  locationError: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.error,
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.light.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    marginTop: 28,
    gap: 8,
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  createButtonText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#ffffff",
  },
  suggestionsContainer: {
    marginTop: 4,
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    overflow: "hidden",
  },
  suggestionItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  suggestionText: {
    fontSize: 14,
    color: Colors.light.textSecondary,
  },
});
