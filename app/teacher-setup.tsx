import React, { useCallback, useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  Alert,
  Platform,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  TextInput,
  Modal,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";
import { fetch } from "expo/fetch";
import type { Session } from "@shared/schema";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function TeacherDashboard() {
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const webBottomInset = Platform.OS === "web" ? 34 : 0;
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [teacherEmail, setTeacherEmail] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState("");
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailSuggestions, setEmailSuggestions] = useState<string[]>([]);
  const [allEmails, setAllEmails] = useState<string[]>([]);

  useEffect(() => {
    checkStoredEmail();
    loadAllEmails();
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

  async function checkStoredEmail() {
    try {
      const stored = await AsyncStorage.getItem("teacher_email");
      if (stored) {
        setTeacherEmail(stored);
        loadSessions(stored);
      } else {
        setShowEmailModal(true);
        setLoading(false);
      }
    } catch {
      setShowEmailModal(true);
      setLoading(false);
    }
  }

  const loadSessions = useCallback(async (email?: string) => {
    const targetEmail = email || teacherEmail;
    if (!targetEmail) return;

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/sessions", baseUrl);
      url.searchParams.append("email", targetEmail);
      const res = await fetch(url.toString());
      const data = await res.json();
      setSessions(data);
    } catch {
      Alert.alert("Error", "Failed to load sessions");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [teacherEmail]);

  useFocusEffect(
    useCallback(() => {
      if (teacherEmail) {
        loadSessions();
      }
    }, [loadSessions, teacherEmail])
  );

  async function handleEmailSubmit(email: string) {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      Alert.alert("Error", "Please enter a valid email");
      return;
    }
    try {
      await AsyncStorage.setItem("teacher_email", trimmedEmail);
      setTeacherEmail(trimmedEmail);
      setShowEmailModal(false);
      setLoading(true);
      loadSessions(trimmedEmail);
    } catch (err) {
      Alert.alert("Error", "Failed to save email");
    }
  }

  function handleEmailInputChange(text: string) {
    setEmailInput(text);
    if (text.length > 1) {
      const filtered = allEmails.filter(e => 
        e.toLowerCase().includes(text.toLowerCase()) && e.toLowerCase() !== text.toLowerCase()
      );
      setEmailSuggestions(filtered.slice(0, 3));
    } else {
      setEmailSuggestions([]);
    }
  }

  function getSessionStatus(session: Session) {
    const now = new Date();
    const start = new Date(session.startTime);
    const end = new Date(session.endTime);
    if (!session.isActive || now > end) return "ended";
    if (now < start) return "upcoming";
    return "live";
  }

  function formatTime(dateStr: string | Date) {
    return new Date(dateStr).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatDate(dateStr: string | Date) {
    return new Date(dateStr).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    });
  }

  async function handleDeleteSession(sessionId: string, className: string) {
    Alert.alert(
      "Delete Session",
      `Delete "${className}" and all its attendance records? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await apiRequest("DELETE", `/api/sessions/${sessionId}`);
              loadSessions();
            } catch (err: any) {
              Alert.alert("Error", err.message || "Failed to delete session");
            }
          },
        },
      ]
    );
  }

  function renderSession({ item }: { item: Session }) {
    const status = getSessionStatus(item);
    return (
      <Pressable
        style={({ pressed }) => [
          styles.sessionCard,
          pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
        ]}
        onPress={() =>
          router.push({ pathname: "/session-detail", params: { id: item.id } })
        }
      >
        <View style={styles.sessionHeader}>
          <View style={styles.sessionInfo}>
            <Text style={styles.className} numberOfLines={1}>
              {item.className}
            </Text>
            <Text style={styles.topicName} numberOfLines={1}>
              {item.topicName}
            </Text>
            {item.teacherName ? (
              <Text style={styles.teacherName} numberOfLines={1}>
                By: {item.teacherName}
              </Text>
            ) : null}
          </View>
          <View style={styles.sessionActions}>
            <View
              style={[
                styles.statusBadge,
                status === "live" && styles.liveBadge,
                status === "upcoming" && styles.upcomingBadge,
                status === "ended" && styles.endedBadge,
              ]}
            >
              {status === "live" && (
                <View style={styles.liveDot} />
              )}
              <Text
                style={[
                  styles.statusText,
                  status === "live" && styles.liveText,
                  status === "upcoming" && styles.upcomingText,
                  status === "ended" && styles.endedText,
                ]}
              >
                {status === "live" ? "Live" : status === "upcoming" ? "Upcoming" : "Ended"}
              </Text>
            </View>
            <Pressable
              style={styles.deleteIconBtn}
              onPress={(e) => {
                e.stopPropagation?.();
                handleDeleteSession(item.id, item.className);
              }}
              hitSlop={8}
            >
              <Ionicons name="trash-outline" size={18} color={Colors.light.error} />
            </Pressable>
          </View>
        </View>
        <View style={styles.sessionMeta}>
          <View style={styles.metaItem}>
            <Ionicons name="calendar-outline" size={14} color={Colors.light.textSecondary} />
            <Text style={styles.metaText}>{formatDate(item.startTime)}</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="time-outline" size={14} color={Colors.light.textSecondary} />
            <Text style={styles.metaText}>
              {formatTime(item.startTime)} - {formatTime(item.endTime)}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="location-outline" size={14} color={Colors.light.textSecondary} />
            <Text style={styles.metaText}>{item.radiusMeters}m radius</Text>
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.replace("/")}>
          <Ionicons name="arrow-back" size={24} color={Colors.light.text} />
        </Pressable>
        <Text style={styles.headerTitle}>My Sessions</Text>
        <Pressable 
          style={styles.logoutBtn} 
          onPress={() => {
            Alert.alert("Switch Teacher", "Do you want to switch to a different teacher email?", [
              { text: "Cancel", style: "cancel" },
              { text: "Switch", onPress: () => {
                AsyncStorage.removeItem("teacher_email");
                setTeacherEmail(null);
                setShowEmailModal(true);
              }}
            ]);
          }}
        >
          <Ionicons name="log-out-outline" size={22} color={Colors.light.textSecondary} />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.light.primary} />
        </View>
      ) : (
        <FlatList
          data={sessions}
          keyExtractor={(item) => item.id}
          renderItem={renderSession}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + webBottomInset + 100 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadSessions();
              }}
              tintColor={Colors.light.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={48} color="#d1d5db" />
              <Text style={styles.emptyTitle}>No Sessions Yet</Text>
              <Text style={styles.emptyDesc}>
                Tap the + button to create your first attendance session
              </Text>
            </View>
          }
          scrollEnabled={sessions.length > 0}
        />
      )}

      <Pressable
        style={({ pressed }) => [
          styles.fab,
          { bottom: insets.bottom + webBottomInset + 24 },
          pressed && { transform: [{ scale: 0.95 }] },
        ]}
        onPress={() => router.push("/create-session")}
      >
        <Ionicons name="add" size={28} color="#ffffff" />
      </Pressable>

      <Modal
        visible={showEmailModal}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Teacher Login</Text>
            <Text style={styles.modalDesc}>Enter your email to manage your sessions</Text>
            
            <TextInput
              style={styles.modalInput}
              placeholder="teacher@example.com"
              value={emailInput}
              onChangeText={handleEmailInputChange}
              keyboardType="email-address"
              autoCapitalize="none"
              autoFocus
            />

            {emailSuggestions.length > 0 && (
              <View style={styles.suggestionsContainer}>
                {emailSuggestions.map((email, index) => (
                  <Pressable 
                    key={index} 
                    style={styles.suggestionItem}
                    onPress={() => {
                      setEmailInput(email);
                      setEmailSuggestions([]);
                    }}
                  >
                    <Text style={styles.suggestionText}>{email}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            <Pressable 
              style={styles.modalButton}
              onPress={() => handleEmailSubmit(emailInput)}
            >
              <Text style={styles.modalButtonText}>Continue</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
  logoutBtn: {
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  sessionCard: {
    backgroundColor: Colors.light.surface,
    borderRadius: 16,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
    marginBottom: 4,
  },
  sessionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  sessionInfo: {
    flex: 1,
    marginRight: 12,
    gap: 4,
  },
  className: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
  },
  topicName: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  teacherName: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.primary,
  },
  sessionActions: {
    alignItems: "flex-end",
    gap: 8,
  },
  deleteIconBtn: {
    padding: 4,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 5,
  },
  liveBadge: {
    backgroundColor: "#dcfce7",
  },
  upcomingBadge: {
    backgroundColor: "#fef3c7",
  },
  endedBadge: {
    backgroundColor: "#f3f4f6",
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.light.success,
  },
  statusText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  liveText: {
    color: Colors.light.success,
  },
  upcomingText: {
    color: Colors.light.warning,
  },
  endedText: {
    color: Colors.light.textSecondary,
  },
  sessionMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 100,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
  },
  emptyDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    maxWidth: 240,
  },
  fab: {
    position: "absolute",
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.light.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: Colors.light.text,
    marginBottom: 8,
  },
  modalDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
    textAlign: "center",
    marginBottom: 20,
  },
  modalInput: {
    width: "100%",
    height: 50,
    backgroundColor: "#f3f4f6",
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    color: Colors.light.text,
    marginBottom: 12,
  },
  modalButton: {
    width: "100%",
    height: 50,
    backgroundColor: Colors.light.primary,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 8,
  },
  modalButtonText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  suggestionsContainer: {
    width: "100%",
    marginBottom: 12,
    backgroundColor: "#f9fafb",
    borderRadius: 12,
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
