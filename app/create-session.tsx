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
  ScrollView,
  StatusBar,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { apiRequest } from "@/lib/query-client";
import Colors from "@/constants/colors";

const CLASS_OPTIONS = [
  "Anatomy",
  "Physiology",
  "Biochemistry",
  "Pharmacology",
  "Pathology",
  "Microbiology",
  "Forensic Medicine",
  "Community Medicine",
  "Medicine",
  "Surgery",
  "Pediatrics",
  "Obstetrics & Gynecology",
  "Ophthalmology",
  "ENT",
  "Other",
];

export default function CreateSessionScreen() {
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const webBottomInset = Platform.OS === "web" ? 34 : 0;

  const [className, setClassName] = useState("");
  const [customClass, setCustomClass] = useState("");
  const [topicName, setTopicName] = useState("");
  const [radiusMeters, setRadiusMeters] = useState("150");
  const [durationMinutes, setDurationMinutes] = useState("60");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showClassPicker, setShowClassPicker] = useState(false);

  useEffect(() => {
    fetchLocation();
  }, []);

  async function fetchLocation() {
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
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          Alert.alert("Permission Denied", "Location is required to set session area");
          return;
        }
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

  async function handleCreate() {
    const finalClass = className === "Other" ? customClass : className;
    if (!finalClass.trim()) {
      Alert.alert("Error", "Please select a class");
      return;
    }
    if (!topicName.trim()) {
      Alert.alert("Error", "Please enter a topic name");
      return;
    }
    if (latitude == null || longitude == null) {
      Alert.alert("Error", "Location not available. Tap refresh to try again.");
      return;
    }

    const radius = parseInt(radiusMeters) || 150;
    const duration = parseInt(durationMinutes) || 60;
    const now = new Date();
    const endTime = new Date(now.getTime() + duration * 60000);

    setSubmitting(true);
    try {
      await apiRequest("POST", "/api/sessions", {
        className: finalClass.trim(),
        topicName: topicName.trim(),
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
        <Text style={styles.sectionLabel}>CLASS</Text>
        <Pressable
          style={styles.pickerButton}
          onPress={() => setShowClassPicker(!showClassPicker)}
        >
          <Text
            style={[
              styles.pickerText,
              !className && styles.placeholderText,
            ]}
          >
            {className || "Select class..."}
          </Text>
          <Ionicons
            name={showClassPicker ? "chevron-up" : "chevron-down"}
            size={20}
            color={Colors.light.textSecondary}
          />
        </Pressable>

        {showClassPicker && (
          <View style={styles.optionsContainer}>
            {CLASS_OPTIONS.map((opt) => (
              <Pressable
                key={opt}
                style={[
                  styles.optionItem,
                  className === opt && styles.optionSelected,
                ]}
                onPress={() => {
                  setClassName(opt);
                  setShowClassPicker(false);
                }}
              >
                <Text
                  style={[
                    styles.optionText,
                    className === opt && styles.optionTextSelected,
                  ]}
                >
                  {opt}
                </Text>
                {className === opt && (
                  <Ionicons name="checkmark" size={18} color={Colors.light.primary} />
                )}
              </Pressable>
            ))}
          </View>
        )}

        {className === "Other" && (
          <>
            <Text style={styles.sectionLabel}>CUSTOM CLASS NAME</Text>
            <TextInput
              style={styles.input}
              value={customClass}
              onChangeText={setCustomClass}
              placeholder="Enter class name"
              placeholderTextColor="#9ca3af"
            />
          </>
        )}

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

        <Text style={styles.sectionLabel}>YOUR LOCATION</Text>
        <View style={styles.locationCard}>
          {locationLoading ? (
            <View style={styles.locationLoading}>
              <ActivityIndicator color={Colors.light.primary} />
              <Text style={styles.locationLoadingText}>Getting GPS location...</Text>
            </View>
          ) : latitude != null && longitude != null ? (
            <View style={styles.locationInfo}>
              <View style={styles.locationRow}>
                <Ionicons name="location" size={18} color={Colors.light.success} />
                <Text style={styles.locationText}>
                  {latitude.toFixed(6)}, {longitude.toFixed(6)}
                </Text>
              </View>
              <Pressable style={styles.refreshBtn} onPress={fetchLocation}>
                <Ionicons name="refresh" size={18} color={Colors.light.primary} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.locationInfo}>
              <Text style={styles.locationError}>Location unavailable</Text>
              <Pressable style={styles.refreshBtn} onPress={fetchLocation}>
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
  pickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.light.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  pickerText: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: Colors.light.text,
  },
  placeholderText: {
    color: "#9ca3af",
  },
  optionsContainer: {
    backgroundColor: Colors.light.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginTop: 8,
    overflow: "hidden",
  },
  optionItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 0.5,
    borderBottomColor: Colors.light.border,
  },
  optionSelected: {
    backgroundColor: Colors.light.primaryLight,
  },
  optionText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.text,
  },
  optionTextSelected: {
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.primary,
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
});
