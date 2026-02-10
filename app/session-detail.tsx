import React, { useState, useCallback } from "react";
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
  ScrollView,
} from "react-native";
import { router, useLocalSearchParams, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";
import { fetch } from "expo/fetch";
import type { Session, AttendanceRecord } from "@shared/schema";

export default function SessionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const webBottomInset = Platform.OS === "web" ? 34 : 0;

  const [session, setSession] = useState<Session | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [ending, setEnding] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editClassName, setEditClassName] = useState("");
  const [editTopicName, setEditTopicName] = useState("");
  const [editTeacherName, setEditTeacherName] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const baseUrl = getApiUrl();
      const sessionUrl = new URL(`/api/sessions/${id}`, baseUrl);
      const attendanceUrl = new URL(`/api/sessions/${id}/attendance`, baseUrl);

      const [sessionRes, attendanceRes] = await Promise.all([
        fetch(sessionUrl.toString()),
        fetch(attendanceUrl.toString()),
      ]);

      const sessionData = await sessionRes.json();
      const attendanceData = await attendanceRes.json();

      setSession(sessionData);
      setRecords(attendanceData);
      setEditClassName(sessionData.className);
      setEditTopicName(sessionData.topicName);
      setEditTeacherName(sessionData.teacherName || "");
    } catch {
      Alert.alert("Error", "Failed to load session data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      loadData();
      const interval = setInterval(loadData, 10000);
      return () => clearInterval(interval);
    }, [loadData])
  );

  async function handleEndSession() {
    Alert.alert(
      "End Session",
      "Are you sure you want to end this session? Students will no longer be able to submit attendance.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "End Session",
          style: "destructive",
          onPress: async () => {
            setEnding(true);
            try {
              await apiRequest("POST", `/api/sessions/${id}/end`);
              loadData();
            } catch (err: any) {
              Alert.alert("Error", err.message || "Failed to end session");
            } finally {
              setEnding(false);
            }
          },
        },
      ]
    );
  }

  async function handleDeleteSession() {
    Alert.alert(
      "Delete Session",
      "This will permanently delete this session and all its attendance records. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await apiRequest("DELETE", `/api/sessions/${id}`);
              router.back();
            } catch (err: any) {
              Alert.alert("Error", err.message || "Failed to delete session");
            }
          },
        },
      ]
    );
  }

  async function handleSaveEdit() {
    setSaving(true);
    try {
      await apiRequest("PUT", `/api/sessions/${id}`, {
        className: editClassName.trim(),
        topicName: editTopicName.trim(),
        teacherName: editTeacherName.trim(),
      });
      setEditMode(false);
      loadData();
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to update session");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAttendance(recordId: string, rollNum: string) {
    Alert.alert(
      "Remove Attendance",
      `Remove attendance for roll number ${rollNum}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            try {
              await apiRequest("DELETE", `/api/attendance/${recordId}`);
              loadData();
            } catch (err: any) {
              Alert.alert("Error", err.message || "Failed to remove record");
            }
          },
        },
      ]
    );
  }

  async function handleSendEmail() {
    setEmailSending(true);
    try {
      await apiRequest("POST", `/api/sessions/${id}/email`);
      Alert.alert("Success", "Attendance report emailed successfully!");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Failed to send email");
    } finally {
      setEmailSending(false);
    }
  }

  function getStatus() {
    if (!session) return "ended";
    const now = new Date();
    const end = new Date(session.endTime);
    if (!session.isActive || now > end) return "ended";
    const start = new Date(session.startTime);
    if (now < start) return "upcoming";
    return "live";
  }

  if (loading || !session) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.light.primary} />
        </View>
      </View>
    );
  }

  const status = getStatus();

  if (editMode) {
    return (
      <View style={[styles.container, { paddingTop: insets.top + webTopInset }]}>
        <StatusBar barStyle="dark-content" />
        <View style={styles.header}>
          <Pressable style={styles.backBtn} onPress={() => setEditMode(false)}>
            <Ionicons name="close" size={24} color={Colors.light.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Edit Session</Text>
          <View style={{ width: 44 }} />
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + webBottomInset + 20 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.editLabel}>CLASS NAME</Text>
          <TextInput style={styles.editInput} value={editClassName} onChangeText={setEditClassName} placeholder="Class name" placeholderTextColor="#9ca3af" />
          <Text style={styles.editLabel}>TOPIC</Text>
          <TextInput style={styles.editInput} value={editTopicName} onChangeText={setEditTopicName} placeholder="Topic" placeholderTextColor="#9ca3af" />
          <Text style={styles.editLabel}>TEACHER NAME</Text>
          <TextInput style={styles.editInput} value={editTeacherName} onChangeText={setEditTeacherName} placeholder="Teacher name" placeholderTextColor="#9ca3af" />
          <Pressable
            style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.9 }, saving && { opacity: 0.6 }]}
            onPress={handleSaveEdit}
            disabled={saving}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveBtnText}>Save Changes</Text>}
          </Pressable>
        </ScrollView>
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
        <Text style={styles.headerTitle} numberOfLines={1}>
          {session.className}
        </Text>
        <Pressable style={styles.backBtn} onPress={() => setEditMode(true)}>
          <Ionicons name="create-outline" size={22} color={Colors.light.primary} />
        </Pressable>
      </View>

      <View style={styles.infoCard}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Topic</Text>
          <Text style={styles.infoValue}>{session.topicName}</Text>
        </View>
        {session.teacherName ? (
          <>
            <View style={styles.divider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Teacher</Text>
              <Text style={styles.infoValue}>{session.teacherName}</Text>
            </View>
          </>
        ) : null}
        <View style={styles.divider} />
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Time</Text>
          <Text style={styles.infoValue}>
            {new Date(session.startTime).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            -{" "}
            {new Date(session.endTime).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Status</Text>
          <View
            style={[
              styles.statusBadge,
              status === "live" && styles.liveBadge,
              status === "upcoming" && styles.upcomingBadge,
              status === "ended" && styles.endedBadge,
            ]}
          >
            {status === "live" && <View style={styles.liveDot} />}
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
        </View>
        <View style={styles.divider} />
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Present</Text>
          <Text style={[styles.infoValue, { color: Colors.light.success, fontFamily: "Inter_700Bold" as const }]}>
            {records.length}
          </Text>
        </View>
      </View>

      <View style={styles.actionRow}>
        {status === "live" && (
          <Pressable
            style={({ pressed }) => [
              styles.actionBtn,
              styles.endBtn,
              pressed && { opacity: 0.9 },
              ending && { opacity: 0.6 },
            ]}
            onPress={handleEndSession}
            disabled={ending}
          >
            {ending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Ionicons name="stop-circle" size={20} color="#fff" />
            )}
            <Text style={styles.actionBtnText}>End</Text>
          </Pressable>
        )}
        <Pressable
          style={({ pressed }) => [
            styles.actionBtn,
            styles.emailBtn,
            pressed && { opacity: 0.9 },
            emailSending && { opacity: 0.6 },
          ]}
          onPress={handleSendEmail}
          disabled={emailSending}
        >
          {emailSending ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Ionicons name="mail" size={20} color="#fff" />
          )}
          <Text style={styles.actionBtnText}>Email</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [
            styles.actionBtn,
            styles.deleteBtn,
            pressed && { opacity: 0.9 },
          ]}
          onPress={handleDeleteSession}
        >
          <Ionicons name="trash" size={20} color="#fff" />
          <Text style={styles.actionBtnText}>Delete</Text>
        </Pressable>
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Attendance ({records.length})</Text>
      </View>

      <FlatList
        data={records}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <View style={styles.recordItem}>
            <View style={styles.recordNumber}>
              <Text style={styles.recordNumberText}>{index + 1}</Text>
            </View>
            <View style={styles.recordInfo}>
              <Text style={styles.rollText}>{item.rollNumber}</Text>
              <Text style={styles.timeText}>
                {new Date(item.submittedAt).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </Text>
            </View>
            <Pressable
              style={styles.deleteRecordBtn}
              onPress={() => handleDeleteAttendance(item.id, item.rollNumber)}
            >
              <Ionicons name="close-circle" size={20} color={Colors.light.error} />
            </Pressable>
          </View>
        )}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: insets.bottom + webBottomInset + 20 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor={Colors.light.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyList}>
            <Ionicons name="people-outline" size={36} color="#d1d5db" />
            <Text style={styles.emptyText}>No attendance recorded yet</Text>
          </View>
        }
        scrollEnabled={records.length > 0}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  center: {
    flex: 1,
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
    flex: 1,
    textAlign: "center",
  },
  infoCard: {
    backgroundColor: Colors.light.surface,
    marginHorizontal: 16,
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  infoLabel: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  infoValue: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
    maxWidth: "60%",
    textAlign: "right" as const,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.light.border,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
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
  actionRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 8,
    marginTop: 16,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
  },
  endBtn: {
    backgroundColor: Colors.light.warning,
  },
  emailBtn: {
    backgroundColor: Colors.light.primary,
  },
  deleteBtn: {
    backgroundColor: Colors.light.error,
  },
  actionBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#ffffff",
  },
  listHeader: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 8,
  },
  listTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
  },
  listContent: {
    paddingHorizontal: 16,
  },
  recordItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.light.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    gap: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  recordNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.light.primaryLight,
    alignItems: "center",
    justifyContent: "center",
  },
  recordNumberText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.primary,
  },
  recordInfo: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  rollText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.text,
  },
  timeText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  deleteRecordBtn: {
    padding: 4,
  },
  emptyList: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 40,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.textSecondary,
  },
  editLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.textSecondary,
    letterSpacing: 0.5,
    marginTop: 20,
    marginBottom: 8,
  },
  editInput: {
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
  saveBtn: {
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 28,
  },
  saveBtnText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#ffffff",
  },
});
