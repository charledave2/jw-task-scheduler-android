@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package com.quarry.congregationscheduler

import android.content.Intent
import android.content.ClipData
import androidx.core.content.FileProvider
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Canvas
import android.graphics.Paint
import android.net.Uri
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.ui.platform.testTag
import androidx.core.content.res.ResourcesCompat
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.material3.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.twotone.*
import androidx.compose.material.icons.twotone.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.runtime.*
import androidx.compose.runtime.SideEffect
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import kotlin.math.roundToInt
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.delay
import java.io.ByteArrayOutputStream
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.format.DateTimeFormatter


class MainActivity : AppCompatActivity() {
    internal val taskNotification = mutableStateOf<TaskNotificationTarget?>(null)
    private lateinit var appLock: AppLockController
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        taskNotification.value = TaskPush.target(intent)
        appLock = AppLockController(this)
        setContent { AppSecurityShell(this, appLock) }
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // Keep the original launch intent and its lifecycle metadata.
        taskNotification.value = TaskPush.target(intent)
    }
    override fun onStop() { appLock.onBackground(); super.onStop() }
    override fun onDestroy() { appLock.dispose(); super.onDestroy() }
}

private const val WORKSPACE_CACHE_MS = 60_000L

private data class TimedWorkspaceValue<T>(val value: T, val savedAt: Long = android.os.SystemClock.elapsedRealtime()) {
    fun isFresh() = android.os.SystemClock.elapsedRealtime() - savedAt < WORKSPACE_CACHE_MS
}

private data class SchedulePosterKey(
    val congregation: String,
    val meetings: List<Meeting>,
    val period: String,
    val departments: List<Pair<String, String>>
)

class AppStore(context: android.content.Context) {
    private val appContext = context.applicationContext
    private val api = ApiClient(context)
    private val local by lazy { LocalWorkspaceStore(appContext) }
    private suspend fun <T> localIo(block: LocalWorkspaceStore.() -> T): T = withContext(Dispatchers.IO) { local.block() }
    private val scheduleLoads = ScheduleLoadGate()
    private val monthlySchedules = android.util.LruCache<YearMonth, TimedWorkspaceValue<ScheduleData>>(6)
    private val monthlyReviews = android.util.LruCache<YearMonth, TimedWorkspaceValue<List<TaskReview>>>(6)
    private val reviewHistoryLock = Mutex()
    private var historyLoadedAt = 0L
    private var workspaceRevision = 0L
    private var reviewRevision = 0L
    private var accountRevision = 0L
    private val photoSlots = Semaphore(3)
    private val personPhotoVersions = mutableMapOf<String, String>()
    private val accountPhotoVersions = mutableMapOf<String, String>()
    private val pendingPhotoVersions = mutableMapOf<Pair<Boolean, String>, String>()
    private val renderedPosters = object : android.util.LruCache<SchedulePosterKey, Bitmap>(24 * 1024 * 1024) {
        override fun sizeOf(key: SchedulePosterKey, value: Bitmap): Int = value.allocationByteCount
    }
    private val preferences = context.getSharedPreferences("scheduler_preferences", android.content.Context.MODE_PRIVATE)
    val user = mutableStateOf<UserInfo?>(null)
    val data = mutableStateOf<ScheduleData?>(null)
    val taskReviews = mutableStateOf<List<TaskReview>>(emptyList())
    val allTaskReviews = mutableStateOf<List<TaskReview>?>(null)
    val users = mutableStateOf<List<ManagedUser>>(emptyList())
    val accountsLoading = mutableStateOf(false)
    val loading = mutableStateOf(false)
    val restoringSession = mutableStateOf(false)
    val error = mutableStateOf<String?>(null)
    val online = mutableStateOf(false)
    val lastSyncedAt = mutableStateOf(preferences.getString("last_successful_sync", null))
    val page = mutableStateOf("Home")
    val month = mutableStateOf(YearMonth.now())
    val dataMonth = mutableStateOf<YearMonth?>(null)
    val themeMode = mutableStateOf(
        preferences.getString("theme_mode", null)
            ?: if (preferences.getBoolean("dark_appearance", false)) "dark" else "light"
    )
    val colorPalette = mutableStateOf(preferences.getString("color_palette", "forest") ?: "forest")
    val fontScale = mutableFloatStateOf(preferences.getFloat("font_scale", 1f))
    val avatar = mutableStateOf<ImageBitmap?>(null)
    val accountPhotos = mutableStateOf<Map<String, ImageBitmap>>(emptyMap())
    val personPhotos = mutableStateOf<Map<String, ImageBitmap>>(emptyMap())
    val calendarRequestedDate = mutableStateOf<LocalDate?>(null)
    val calendarShouldOpenDate = mutableStateOf(false)
    val mode = mutableStateOf(preferences.getString("workspace_mode", null))
    val localConfig = mutableStateOf<LocalWorkspaceConfig?>(null)
    val cloudConfig = mutableStateOf<LocalWorkspaceConfig?>(null)
    val autoBackup = mutableStateOf(LocalWorkspaceStore.AutoBackupInfo(false, null, null, null))
    val availableUpdate = mutableStateOf<AppUpdate?>(null)
    val updateError = mutableStateOf<String?>(null)
    val updateDownloading = mutableStateOf(false)
    val updateProgress = mutableFloatStateOf(0f)
    val localMode get() = mode.value == "local"
    val workspaceConfig get() = if (localMode) localConfig.value else cloudConfig.value

    private fun invalidateSchedules() {
        workspaceRevision++
        reviewRevision++
        monthlySchedules.evictAll()
        monthlyReviews.evictAll()
        renderedPosters.evictAll()
    }

    private fun clearWorkspaceCaches() {
        invalidateSchedules()
        accountRevision++
        accountsLoading.value = false
        allTaskReviews.value = null
        pendingPhotoVersions.clear()
        personPhotoVersions.clear()
        accountPhotoVersions.clear()
        personPhotos.value = emptyMap()
        accountPhotos.value = emptyMap()
    }

    suspend fun schedulePoster(congregation: String, meetings: List<Meeting>, period: String, departments: List<Pair<String, String>>): Bitmap {
        val key = SchedulePosterKey(congregation, meetings, period, departments)
        renderedPosters.get(key)?.let { return it }
        val revision = workspaceRevision
        val bitmap = withContext(Dispatchers.Default) { renderSchedulePoster(appContext, congregation, meetings, period, departments) }
        if (revision == workspaceRevision) renderedPosters.put(key, bitmap)
        return bitmap
    }

    suspend fun createLocalWorkspace(name: String) {
        mode.value = "local"
        preferences.edit().putString("workspace_mode", "local").putString("local_display_name", "Administrator").apply()
        localIo { settings(WorkspaceSettings(name.trim().ifBlank { "My Congregation" }, "18:00", "15:30", "07:45")) }
        user.value = UserInfo("local-admin", "local", preferences.getString("local_display_name", "Administrator") ?: "Administrator", "admin", "local")
    }
    suspend fun exportLocalBackup(): String = localIo { export() }
    suspend fun importLocalBackup(content: String) { localIo { import(content) }; clearWorkspaceCaches() }
    suspend fun configureAutoBackupFolder(uri: Uri): String {
        val folder = localIo { configureAutoBackupFolder(uri) }
        refreshAutoBackupInfo()
        return folder
    }
    suspend fun setAutoBackupEnabled(enabled: Boolean) { localIo { setAutoBackupEnabled(enabled) }; refreshAutoBackupInfo() }
    suspend fun refreshAutoBackupInfo() { autoBackup.value = localIo { autoBackupInfo() } }
    private val updatePromptSession = UpdatePromptSession()
    private var knownUpdate: AppUpdate? = null
    fun beginUpdateSession() {
        updatePromptSession.begin()
        if (!updateDownloading.value) availableUpdate.value = knownUpdate
    }
    suspend fun checkAppUpdate() {
        if (updatePromptSession.dismissed || updateDownloading.value) return
        val session = updatePromptSession.generation
        val found = runCatching { AppUpdater.checkForUpdate() }.getOrNull()
        if (!updatePromptSession.accepts(session) || updateDownloading.value) return
        if (found != null) knownUpdate = found
        availableUpdate.value = found ?: knownUpdate
    }
    fun dismissAppUpdate() { updatePromptSession.dismiss(); availableUpdate.value = null }
    suspend fun refreshPageAccess() {
        if (localMode || user.value == null) return
        try { user.value = api.getMe() } catch (e: Exception) {
            if (e is SessionExpiredException) user.value = api.cachedUser()
        }
    }
    fun syncPush() { if (!localMode && user.value != null) TaskPush.schedule(appContext) }
    suspend fun notificationStatus() = api.pushStatus()
    suspend fun retryNotifications() = api.retryPush()
    suspend fun personnelLinks() = api.personnelLinks()
    suspend fun linkPersonnel(userId: String, personId: String?) = api.linkPersonnel(userId, personId)

    fun canOpenPage(page: String): Boolean = localMode || accountCanOpenPage(user.value, page)
    suspend fun downloadAndInstallUpdate(context: android.content.Context) {
        val update = availableUpdate.value ?: return
        updateDownloading.value = true
        updateProgress.value = 0f
        updateError.value = null
        try {
            val apk = AppUpdater.download(context, update) { updateProgress.value = it }
            AppUpdater.install(context, apk)
        } catch(e:Exception) { updateError.value=e.message ?: "Could not download the update."; throw e }
        finally { updateDownloading.value = false }
    }
    suspend fun enableSharedWorkspace() { preferences.edit().putString("workspace_mode", "shared").apply(); mode.value = "shared"; load() }
    fun chooseSharedWorkspace() { mode.value = "shared"; preferences.edit().putString("workspace_mode", "shared").apply() }
    fun returnToWorkspaceSetup() { scheduleLoads.invalidate(); clearWorkspaceCaches(); mode.value = null; preferences.edit().remove("workspace_mode").apply() }
    suspend fun saveLocalConfig(config:LocalWorkspaceConfig) { localIo { saveConfig(config) }; invalidateSchedules(); localConfig.value=config; refreshAutoBackupInfo() }
    suspend fun saveCloudConfig(config:LocalWorkspaceConfig) { cloudConfig.value=api.saveWorkspaceConfig(config); invalidateSchedules() }

    suspend fun initialize() {
        loading.value = true
        restoringSession.value = false
        error.value = null
        try {
            if (mode.value == "local") {
                user.value = UserInfo("local-admin", "local", preferences.getString("local_display_name", "Administrator") ?: "Administrator", "admin", "local")
                refreshAvatar()
                load()
                return
            }
            val saved = withContext(Dispatchers.IO) { api.hasSession() to api.cachedUser() }
            if (mode.value == null && !saved.first) return
            if (saved.first) mode.value = "shared"
            user.value = saved.second
            user.value = api.getMe()
            mode.value = "shared"
            preferences.edit().putString("workspace_mode", "shared").apply()
            syncPush()
            refreshAvatar()
            load()
        } catch (e: Exception) {
            if (e is kotlinx.coroutines.CancellationException) throw e
            if (e is SessionExpiredException) user.value = api.cachedUser()
            else {
                restoringSession.value = user.value == null && mode.value == "shared"
                error.value = "Could not reconnect. Your saved sign-in is kept. Check your connection, unlock your device, and try again."
                if (user.value != null) {
                    mode.value = "shared"
                    preferences.edit().putString("workspace_mode", "shared").apply()
                }
            }
        } finally { loading.value = false }
    }
    suspend fun login(username: String, password: String) {
        loading.value = true; error.value = null
        try { mode.value = "shared"; preferences.edit().putString("workspace_mode", "shared").apply(); user.value = api.login(username.trim(), password); syncPush(); refreshAvatar(); load(); page.value = "Home" }
        catch (e: Exception) { error.value = e.message ?: "Could not sign in."; user.value = null }
        finally { loading.value = false }
    }
    suspend fun load(useCachedSchedule: Boolean = false) {
        val requestedMonth = month.value
        val requestedMode = mode.value
        val requestedUser = user.value?.id
        val ticket = scheduleLoads.begin()
        fun isCurrent() = scheduleLoads.accepts(ticket) && month.value == requestedMonth && mode.value == requestedMode && user.value?.id == requestedUser
        loading.value = true
        error.value = null
        try {
            coroutineScope {
                val revision = workspaceRevision
                val reviewsRevision = reviewRevision
                val reviews = async {
                    try {
                        loadReviewsMonth(requestedMonth, forceRefresh = !useCachedSchedule)
                    } catch (cancelled: kotlinx.coroutines.CancellationException) {
                        throw cancelled
                    } catch (_: Exception) {
                        emptyList()
                    }
                }
                val cached = if (useCachedSchedule) monthlySchedules.get(requestedMonth)?.takeIf { it.isFresh() } else null
                val config = when {
                    cached != null && workspaceConfig != null -> checkNotNull(workspaceConfig)
                    requestedMode == "local" -> localIo { config() }
                    else -> api.loadWorkspaceConfig()
                }
                val loaded = cached?.value ?: if (requestedMode == "local") localIo { schedule(requestedMonth) } else api.loadSchedule(requestedMonth, config)
                if (!isCurrent() || workspaceRevision != revision) return@coroutineScope
                if (requestedMode == "local") localConfig.value = config
                else cloudConfig.value = config
                if (requestedMode != "local" && cached == null) {
                    val syncedAt = java.time.Instant.now().toString()
                    lastSyncedAt.value = syncedAt
                    preferences.edit().putString("last_successful_sync", syncedAt).apply()
                }
                if (cached == null) monthlySchedules.put(requestedMonth, TimedWorkspaceValue(loaded))
                if (dataMonth.value != requestedMonth) taskReviews.value = emptyList()
                data.value = loaded
                dataMonth.value = requestedMonth
                if (requestedMode == "local") refreshAutoBackupInfo()
                val loadedReviews = reviews.await()
                if (!isCurrent() || workspaceRevision != revision) return@coroutineScope
                if (reviewsRevision == reviewRevision) taskReviews.value = loadedReviews
                if (requestedMonth == YearMonth.now()) {
                    if (canOpenPage("Schedule Calendar")) ScheduleWidgets.update(appContext, loaded)
                    else ScheduleWidgets.clear(appContext)
                }
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled }
        catch (e: Exception) { if (isCurrent()) error.value = e.message ?: "Could not load the schedule."; throw e }
        finally { if (scheduleLoads.accepts(ticket)) loading.value = false }
    }
    fun setNetworkAvailable(value: Boolean) { online.value = value }
    suspend fun consumeLocalRecoveryNotice(): String? = localIo { consumeRecoveryNotice() }
    suspend fun reviewTask(meeting: Meeting, slot: Slot, status: String, substitute: Person? = null, originalStatus: String? = null) {
        val reason = if (status == "cancelled") "cancelled" else status
        val savedStatus = if (status == "cancelled") "excused" else status
        val historyStatus = originalStatus ?: status.takeIf { it in setOf("excused", "cancelled", "not_completed") }
        val note = org.json.JSONObject().put("reason", reason)
            .put("original_status", historyStatus ?: org.json.JSONObject.NULL)
            .put("substitute_person_id", substitute?.id ?: org.json.JSONObject.NULL)
            .put("substitute_person_name", substitute?.name ?: "").toString()
        val review = TaskReview(meeting.date, meeting.type, slot.department, slot.key.removePrefix("dept:"), slot.personId ?: "", slot.name ?: "", savedStatus, note)
        if (localMode) { localIo { review(review) }; refreshAutoBackupInfo() } else api.saveTaskReview(meeting, slot, status, substitute, reason, historyStatus)
        val revision = ++reviewRevision
        allTaskReviews.value = null
        val reviewedMonth = YearMonth.from(LocalDate.parse(meeting.date))
        monthlyReviews.remove(reviewedMonth)
        val refreshed = loadReviewsMonth(reviewedMonth, forceRefresh = true)
        if (reviewRevision == revision && dataMonth.value == reviewedMonth) taskReviews.value = refreshed
    }

    private suspend fun loadReviewsMonth(month: YearMonth, forceRefresh: Boolean = false): List<TaskReview> {
        if (!forceRefresh) monthlyReviews.get(month)?.takeIf { it.isFresh() }?.let { return it.value }
        val revision = reviewRevision
        val loaded = if (localMode) localIo { reviews(month) } else api.loadTaskReviews(month)
        if (revision == reviewRevision) monthlyReviews.put(month, TimedWorkspaceValue(loaded))
        return loaded
    }

    suspend fun loadReviewRange(start: LocalDate, end: LocalDate): Pair<List<Meeting>, List<TaskReview>> = coroutineScope {
        val months = generateSequence(YearMonth.from(start)) { it.plusMonths(1) }
            .takeWhile { it <= YearMonth.from(end) }.toList()
        val schedules = months.map { month -> async { loadMonthForExport(month) } }
        val reviews = months.map { month -> async { loadReviewsMonth(month) } }
        val loadedSchedules = schedules.awaitAll()
        val loadedReviews = reviews.awaitAll()
        withContext(Dispatchers.Default) {
            loadedSchedules.flatMap { it.meetings }.filter { runCatching { LocalDate.parse(it.date) in start..end }.getOrDefault(false) } to
                loadedReviews.flatten().filter { runCatching { LocalDate.parse(it.date) in start..end }.getOrDefault(false) }
        }
    }

    suspend fun loadAllTaskReviews(forceRefresh: Boolean = false): List<TaskReview> = reviewHistoryLock.withLock {
        val now = android.os.SystemClock.elapsedRealtime()
        if (!forceRefresh && now - historyLoadedAt < WORKSPACE_CACHE_MS) allTaskReviews.value?.let { return@withLock it }
        val revision = reviewRevision
        val loaded = if (localMode) localIo { allReviews() } else api.loadTaskReviews(allHistory = true)
        if (revision == reviewRevision) {
            allTaskReviews.value = loaded
            historyLoadedAt = android.os.SystemClock.elapsedRealtime()
        }
        loaded
    }
    fun selectCalendarMonth(next: YearMonth) {
        if (next == month.value) return
        error.value = null
        month.value = next
    }
    suspend fun loadMonthForExport(month: YearMonth): ScheduleData {
        monthlySchedules.get(month)?.takeIf { it.isFresh() }?.let { return it.value }
        val revision = workspaceRevision
        val loaded = if (localMode) localIo { schedule(month) } else api.loadSchedule(month, cloudConfig.value ?: api.loadWorkspaceConfig())
        if (revision == workspaceRevision) monthlySchedules.put(month, TimedWorkspaceValue(loaded))
        return loaded
    }
    suspend fun assign(meeting: Meeting, slot: Slot, person: Person?) { if (localMode) localIo { saveAssignment(meeting, slot, person) } else api.assign(meeting, slot, person); invalidateSchedules(); month.value = YearMonth.from(LocalDate.parse(meeting.date)); load() }
    suspend fun savePerson(person: Person) {
        loading.value = true
        try { if (localMode) localIo { savePerson(person) } else if (person.id.isBlank()) api.createPerson(person) else api.updatePerson(person); invalidateSchedules(); load() }
        finally { loading.value = false }
    }
    suspend fun deletePerson(id: String) {
        loading.value = true
        try {
            if (localMode) localIo { deletePerson(id) } else api.deletePerson(id)
            clearPersonPhoto(id)
            invalidateSchedules()
            load()
        }
        finally { loading.value = false }
    }
    suspend fun savePersonPhoto(id: String, uri: Uri) {
        val bytes = withContext(Dispatchers.IO) { encodeAvatar(uri) }
        if (localMode) { localIo { savePhoto("person:$id", bytes) }; data.value?.people?.firstOrNull { it.id == id }?.let { localIo { savePerson(it.copy(avatarUpdatedAt = System.currentTimeMillis().toString())) } } }
        else api.uploadPersonAvatar(id, bytes)
        clearPersonPhoto(id)
        invalidateSchedules()
        load()
    }
    suspend fun removePersonPhoto(id: String) {
        if (localMode) localIo { removePhoto("person:$id") } else api.deletePersonAvatar(id)
        clearPersonPhoto(id)
        invalidateSchedules()
        load()
    }
    private fun clearPersonPhoto(id: String) {
        pendingPhotoVersions.remove(false to id)
        personPhotoVersions.remove(id)
        if (id in personPhotos.value) personPhotos.value = personPhotos.value - id
    }

    suspend fun loadPersonPhoto(person: Person) {
        val version = person.avatarUpdatedAt
        if (version == null) {
            clearPersonPhoto(person.id)
            return
        }
        loadRowPhoto(person.id, version, account = false) {
            if (localMode) localIo { photo("person:${person.id}") } else api.downloadPersonAvatar(person.id)
        }
    }

    suspend fun loadUsers() {
        if (localMode) { users.value = emptyList(); return }
        val revision = accountRevision
        accountsLoading.value = true
        try {
            val accounts = api.loadUsers()
            if (revision == accountRevision) users.value = accounts
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (failure: Exception) {
            if (revision == accountRevision) error.value = failure.message
        } finally {
            if (revision == accountRevision) accountsLoading.value = false
        }
    }

    suspend fun loadAccountPhoto(account: ManagedUser) {
        if (!account.hasAvatar) {
            pendingPhotoVersions.remove(true to account.id)
            accountPhotoVersions.remove(account.id)
            accountPhotos.value = accountPhotos.value - account.id
            return
        }
        loadRowPhoto(account.id, account.avatarUpdatedAt ?: "", account = true) { api.downloadAccountAvatar(account.id) }
    }

    private suspend fun loadRowPhoto(id: String, version: String, account: Boolean, fetch: suspend () -> ByteArray?) {
        val versions = if (account) accountPhotoVersions else personPhotoVersions
        val photos = if (account) accountPhotos else personPhotos
        if (versions[id] == version) return
        val revision = accountRevision
        val request = account to id
        pendingPhotoVersions[request] = version
        fun isCurrent() = revision == accountRevision && pendingPhotoVersions[request] == version
        try {
            photoSlots.withPermit {
                if (!isCurrent() || versions[id] == version) return@withPermit
                val photo = fetch()?.let { bytes ->
                    withContext(Dispatchers.IO) { BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap() }
                }
                if (isCurrent()) {
                    photos.value = if (photo == null) photos.value - id else photos.value + (id to photo)
                    versions[id] = version
                }
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (_: Exception) {
            // Keep initials or the most recent photo if the request fails.
        }
    }
    suspend fun savePageAccess(account: ManagedUser, pages: Set<String>) { api.savePageAccess(account,pages); loadUsers() }
    suspend fun resetPassword(account: ManagedUser, password: String, confirm: String) { api.resetUserPassword(account,password,confirm) }
    suspend fun createUser(username: String, displayName: String, password: String, confirmPassword: String, role: String, departments: List<String>, actions: List<String>) {
        api.createUser(username, displayName, password, confirmPassword, role, departments, actions)
        loadUsers()
    }
    suspend fun setActive(user: ManagedUser, active: Boolean) { api.setUserActive(user, active); loadUsers() }
    suspend fun setRole(user: ManagedUser, role: String) { api.setUserRole(user, role); loadUsers() }
    suspend fun deleteUser(user: ManagedUser) { api.deleteUser(user); loadUsers() }
    suspend fun saveWorkspace(settings: WorkspaceSettings) {
        val saved = if (localMode) settings.also { localIo { settings(it) } } else api.saveWorkspace(settings)
        invalidateSchedules()
        data.value = data.value?.copy(settings = saved)
        load()
    }
    suspend fun saveProfile(name: String) { if (localMode) { preferences.edit().putString("local_display_name", name).apply(); user.value = user.value?.copy(displayName = name) } else { val updated = api.saveProfile(name); user.value = user.value?.copy(displayName = updated.displayName) } }
    suspend fun saveAvatar(uri: Uri) {
        val bytes = withContext(Dispatchers.IO) { encodeAvatar(uri) }
        if (localMode) { localIo { savePhoto("local-admin", bytes) }; refreshAvatar() } else api.uploadAvatar(bytes)
        refreshAvatar()
    }
    suspend fun removeAvatar() { if (localMode) localIo { removePhoto("local-admin") } else api.deleteAvatar(); avatar.value = null }
    private suspend fun refreshAvatar() {
        avatar.value = try {
            val bytes = if (localMode) localIo { photo("local-admin") } else api.downloadAvatar()
            bytes?.let { withContext(Dispatchers.IO) { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() } }
        } catch (_: Exception) { null }
    }
    private fun encodeAvatar(uri: Uri): ByteArray {
        val resolver = appContext.contentResolver
        val decoded = if (android.os.Build.VERSION.SDK_INT >= 28) {
            runCatching {
                val source = ImageDecoder.createSource(resolver, uri)
                ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                    val width = info.size.width
                    val height = info.size.height
                    val scale = minOf(1f, 1024f / maxOf(width, height))
                    decoder.setTargetSize((width * scale).toInt().coerceAtLeast(1), (height * scale).toInt().coerceAtLeast(1))
                }
            }.getOrNull()
        } else null
        val bitmap = decoded ?: run {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            runCatching { resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) } }.getOrNull()
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) runCatching {
                resolver.openFileDescriptor(uri, "r")?.use { BitmapFactory.decodeFileDescriptor(it.fileDescriptor, null, bounds) }
            }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                throw IllegalArgumentException("This image provider did not return a readable photo. Try saving the image to your device first, then select it again.")
            }
            var sample = 1
            while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= 512) sample *= 2
            val options = BitmapFactory.Options().apply { inSampleSize = sample }
            val fromStream = runCatching { resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) } }.getOrNull()
            fromStream ?: runCatching {
                resolver.openFileDescriptor(uri, "r")?.use { BitmapFactory.decodeFileDescriptor(it.fileDescriptor, null, options) }
            }.getOrNull() ?: throw IllegalArgumentException("Could not read that photo. Try choosing a JPG or PNG image saved on your device.")
        }
        val cropSize = minOf(bitmap.width, bitmap.height)
        val square = Bitmap.createBitmap(bitmap, (bitmap.width-cropSize)/2, (bitmap.height-cropSize)/2, cropSize, cropSize)
        if (square !== bitmap) bitmap.recycle()
        val scaled = Bitmap.createScaledBitmap(square, 256, 256, true)
        if (scaled !== square) square.recycle()
        val format = if (android.os.Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
        for (quality in listOf(84, 72, 60, 48)) {
            val output = ByteArrayOutputStream()
            scaled.compress(format, quality, output)
            if (output.size() <= 250_000 || quality == 48) { scaled.recycle(); return output.toByteArray() }
        }
        scaled.recycle()
        throw IllegalArgumentException("Could not prepare that photo.")
    }
    fun setFontScale(value: Float) { val next = value.coerceIn(.85f, 1.30f); fontScale.value = next; preferences.edit().putFloat("font_scale", next).apply() }
    fun setThemeMode(mode: String) {
        val value = mode.takeIf { it in setOf("system", "light", "dark") } ?: "system"
        themeMode.value = value
        preferences.edit().putString("theme_mode", value).apply()
    }
    fun setColorPalette(palette: String) {
        val value = SchedulerPaletteOptions.firstOrNull { it.id == palette }?.id ?: "forest"
        colorPalette.value = value
        preferences.edit().putString("color_palette", value).apply()
    }
    suspend fun signOut() { scheduleLoads.invalidate(); clearWorkspaceCaches(); taskReviews.value = emptyList(); ScheduleWidgets.clear(appContext); if (localMode) { user.value = null; data.value = null; mode.value = null; preferences.edit().remove("workspace_mode").apply() } else { api.logout(); user.value = null; data.value = null; users.value = emptyList(); accountPhotos.value = emptyMap(); avatar.value = null; mode.value = null; preferences.edit().remove("workspace_mode").apply() } }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SchedulerApp(appLock: AppLockController) {
    val context = LocalContext.current
    val store = remember { AppStore(context) }
    val scope = rememberCoroutineScope()
    val user by store.user
    val signedIn = user
    val workspaceMode by store.mode
    val page by store.page
    val loading by store.loading
    val error by store.error
    var assignmentTarget by remember { mutableStateOf<Triple<Meeting, Slot, ScheduleData>?>(null) }
    var confirmDelete by remember { mutableStateOf<ManagedUser?>(null) }
    var profileDialog by remember { mutableStateOf(false) }
    var createAccountDialog by remember { mutableStateOf(false) }
    var snack by remember { mutableStateOf<String?>(null) }
    val snackbar = remember { SnackbarHostState() }
    var showSplash by remember { mutableStateOf(true) }
    val backupWriter = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri ->
        if (uri != null) scope.launch { runCatching { val content = store.exportLocalBackup(); withContext(Dispatchers.IO) { context.contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(content) } ?: error("Could not write backup file.") } }.onSuccess { snackbar.showSnackbar("Backup saved.") }.onFailure { snackbar.showSnackbar(it.message ?: "Could not save backup.") } }
    }
    val backupReader = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch { runCatching { withContext(Dispatchers.IO) { context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } ?: error("Could not read backup file.") } }.onSuccess { content -> runCatching { store.importLocalBackup(content); store.load() }.onSuccess { snackbar.showSnackbar("Backup restored.") }.onFailure { snackbar.showSnackbar(it.message ?: "Could not restore backup.") } }.onFailure { snackbar.showSnackbar(it.message ?: "Could not read backup.") } }
    }
    val autoBackupFolderPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) scope.launch {
            runCatching {
                context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                store.configureAutoBackupFolder(uri)
            }.onSuccess { folder -> snackbar.showSnackbar("Automatic backup enabled · $folder · .bcdv") }
                .onFailure { snackbar.showSnackbar(it.message ?: "Could not enable automatic backup.") }
        }
    }
    val installPermissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (AppUpdater.canInstallPackages(context)) scope.launch {
            runCatching { store.downloadAndInstallUpdate(context) }
                .onFailure { snackbar.showSnackbar(it.message ?: "Could not download the update.") }
        }
    }

    var moreOpen by remember { mutableStateOf(false) }
    val profilePhotoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if(uri!=null) scope.launch { try { store.saveAvatar(uri);snackbar.showSnackbar("Profile photo updated.") } catch(e:Exception){snackbar.showSnackbar(e.message ?: "Could not upload photo.")} }
    }
    var calendarLoad by remember { mutableStateOf<Job?>(null) }
    fun loadCalendarMonth(month: YearMonth) {
        if (store.month.value == month && calendarLoad?.isActive == true) return
        store.selectCalendarMonth(month)
        calendarLoad?.cancel()
        if (store.dataMonth.value != month) {
            calendarLoad = scope.launch {
                try { store.load(useCachedSchedule = true) }
                catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled }
                catch (_: Exception) { /* Calendar shows the retry state. */ }
            }
        }
    }
    fun showCalendar(date: LocalDate, showMeeting: Boolean) {
        store.calendarRequestedDate.value = date
        store.calendarShouldOpenDate.value = showMeeting
        store.page.value = "Schedule Calendar"
        loadCalendarMonth(YearMonth.from(date))
    }
    val openCalendar: (LocalDate?) -> Unit = { requestedDate ->
        if (store.canOpenPage("Schedule Calendar")) {
            showCalendar(requestedDate ?: LocalDate.now(), showMeeting = false)
        } else {
            scope.launch { snackbar.showSnackbar("This page is not available for your account.") }
        }
    }
    DisposableEffect(context) {
        val lifecycleOwner = context as? androidx.lifecycle.LifecycleOwner
        val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
            if (event == androidx.lifecycle.Lifecycle.Event.ON_START) {
                store.beginUpdateSession()
                scope.launch { store.checkAppUpdate() }
            }
            if (event == androidx.lifecycle.Lifecycle.Event.ON_RESUME) {
                scope.launch { store.refreshPageAccess(); store.syncPush() }
            }
        }
        lifecycleOwner?.lifecycle?.addObserver(observer)
        onDispose { lifecycleOwner?.lifecycle?.removeObserver(observer) }
    }
    DisposableEffect(context) {
        val manager = context.getSystemService(android.content.Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        val mainHandler = android.os.Handler(context.mainLooper)
        fun publish(network: android.net.Network?) {
            val validated = network?.let(manager::getNetworkCapabilities)?.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
            mainHandler.post { store.setNetworkAvailable(validated) }
        }
        val callback = object : android.net.ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: android.net.Network) = publish(network)
            override fun onCapabilitiesChanged(network: android.net.Network, capabilities: android.net.NetworkCapabilities) {
                mainHandler.post { store.setNetworkAvailable(capabilities.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED)) }
            }
            override fun onLost(network: android.net.Network) { publish(manager.activeNetwork) }
        }
        publish(manager.activeNetwork)
        runCatching { manager.registerDefaultNetworkCallback(callback) }
        onDispose { runCatching { manager.unregisterNetworkCallback(callback) } }
    }
    LaunchedEffect(Unit) {
        try { store.initialize() } finally {
            showSplash = false
            store.checkAppUpdate()
            store.consumeLocalRecoveryNotice()?.let { snackbar.showSnackbar(it, duration = SnackbarDuration.Long) }
        }
    }
    val notificationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { store.syncPush() }
    LaunchedEffect(store.user.value?.id, showSplash, appLock.locked) {
        if (showSplash || appLock.locked || store.localMode || store.user.value == null || !BuildConfig.FCM_ENABLED) return@LaunchedEffect
        val pushPreferences = context.getSharedPreferences("task_push", android.content.Context.MODE_PRIVATE)
        if (android.os.Build.VERSION.SDK_INT >= 33 && !TaskPush.allowed(context) && !pushPreferences.getBoolean("permission_requested", false)) {
            pushPreferences.edit().putBoolean("permission_requested", true).apply()
            notificationPermission.launch(android.Manifest.permission.POST_NOTIFICATIONS)
        } else store.syncPush()
    }
    val notificationActivity = context as? MainActivity
    val taskTarget = notificationActivity?.taskNotification?.value
    LaunchedEffect(taskTarget, store.user.value?.id, showSplash, appLock.locked) {
        val target = taskTarget ?: return@LaunchedEffect
        if (showSplash || appLock.locked || store.user.value == null) return@LaunchedEffect
        notificationActivity?.taskNotification?.value = null
        if (store.localMode || store.user.value?.id != target.accountId) return@LaunchedEffect
        if (target.date != null && store.canOpenPage("Schedule Calendar")) {
            showCalendar(target.date, showMeeting = true)
        } else {
            store.page.value = "Home"
            if (target.date != null) snackbar.showSnackbar("Your account does not have access to Schedule Calendar.")
        }
    }
    LaunchedEffect(error) { error?.let { snackbar.showSnackbar(it) } }

    val systemDark = androidx.compose.foundation.isSystemInDarkTheme()
    val dark = when (store.themeMode.value) {
        "dark" -> true
        "light" -> false
        else -> systemDark
    }
    SchedulerTheme(dark = dark, palette = store.colorPalette.value) {
      val baseDensity = LocalDensity.current
      CompositionLocalProvider(LocalDensity provides Density(baseDensity.density, baseDensity.fontScale * store.fontScale.value)) {
        if (showSplash) {
            LoadingSplashScreen()
        } else if (signedIn == null && workspaceMode == null) {
            WorkspaceModeScreen(onLocal = { name -> scope.launch { runCatching { store.createLocalWorkspace(name); store.load() }.onFailure { snackbar.showSnackbar(it.message ?: "Could not create local workspace.") } } }, onShared = { store.chooseSharedWorkspace() })
        } else if (signedIn == null && store.restoringSession.value) {
            Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(24.dp), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Reconnect to your workspace", style = MaterialTheme.typography.titleLarge)
                    Text(error ?: "Your saved sign-in is kept. Try connecting again.", style = MaterialTheme.typography.bodyMedium)
                    Button(enabled = !loading, onClick = { scope.launch { store.initialize() } }) { Text(if (loading) "Connecting…" else "Try again") }
                    TextButton(enabled = !loading, onClick = { scope.launch { store.signOut(); store.restoringSession.value = false } }) { Text("Sign out") }
                }
            }
        } else if (signedIn == null) {
            LoginScreen(loading = loading, error = error, onLogin = { u, p -> scope.launch { store.login(u, p) } }, onBackToSetup = { store.returnToWorkspaceSetup() })
        } else {
                Scaffold(
                    modifier=Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing),
                    bottomBar={ PreviewBottomNavigation(page=page,moreOpen=moreOpen,canOpen=store::canOpenPage,onMore={moreOpen=true},onNavigate={destination ->
                        if(store.canOpenPage(destination)) {
                            moreOpen=false
                            if(destination=="Schedule Calendar")openCalendar(null) else store.page.value=destination
                        }
                    }) },
                    containerColor = MaterialTheme.colorScheme.background,
                    topBar = {
                      Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        TopAppBar(
                            modifier = Modifier.widthIn(max = 840.dp).fillMaxWidth(),
                            title = { Text(when (page) { "Home" -> store.data.value?.settings?.name ?: "JW Task Scheduler"; else -> uiPageTitle(page) }, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                            navigationIcon = { SchedulerBrandMark(32.dp, Modifier.padding(start = 16.dp, end = 10.dp)) },
                            colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.background)
                        )
                      }
                    },
                    snackbarHost = { SnackbarHost(snackbar) }
                ) { padding ->
                    Column(Modifier.fillMaxSize().padding(padding)) {
                      if (!store.localMode && !store.online.value) OfflineStatusBanner(store.lastSyncedAt.value)
                      Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
                        AnimatedContent(
                            targetState = page,
                            modifier = Modifier.widthIn(max = 840.dp).fillMaxSize(),
                            transitionSpec = { SchedulerMotion.fadeThrough() },
                            label = "app page transition"
                        ) { targetPage ->
                            if (!store.canOpenPage(targetPage)) {
                                LaunchedEffect(targetPage, signedIn.permissions) { store.page.value = "Home" }
                            } else when (targetPage) {
                                "Home" -> HomeScreen(store, onGo = { if(store.canOpenPage(it)) store.page.value = it else scope.launch { snackbar.showSnackbar("This page is not available for your account.") } }, onOpenCalendar = openCalendar)
                                "Schedule Calendar" -> ScheduleCalendarScreen(store, onMonthSelected = ::loadCalendarMonth)
                                "Schedule", "Manage Schedule" -> ScheduleScreen(store, onAssign = { meeting, slot, schedule -> assignmentTarget = Triple(meeting, slot, schedule) })
                                "People Directory" -> PeopleScreen(store)
                                "Reports" -> ReportsScreen(store.data.value, store.workspaceConfig)
                                "Task Review" -> if (store.canOpenPage("Task Review")) TaskReviewScreen(store, onViewTopPerformers = { store.page.value = "Top Performers" }, onReview = { meeting, slot, status, substitute, originalStatus -> try { store.reviewTask(meeting, slot, status, substitute, originalStatus); snackbar.showSnackbar("Task review saved.") } catch (e: Exception) { snackbar.showSnackbar(e.message ?: "Could not save task review.") } }) else TopPerformersScreen(store)
                                "Top Performers" -> TopPerformersScreen(store)
                                "Export Studio" -> ExportScreen(store)
                                "Settings & Accounts", "Settings & accounts" -> SettingsScreen(store, scope, snackbar, appLock = appLock, onDelete = { confirmDelete = it }, onAddAccount = { createAccountDialog = true }, onBackup = { backupWriter.launch("jw-task-scheduler-backup.bcdv") }, onRestore = { backupReader.launch(arrayOf("*/*")) }, onChooseAutoBackupFolder = { autoBackupFolderPicker.launch(null) }, onAutoBackupToggle = { enabled ->
                                    if (enabled && store.autoBackup.value.folderName == null) autoBackupFolderPicker.launch(null)
                                    else scope.launch {
                                        runCatching { store.setAutoBackupEnabled(enabled) }
                                            .onSuccess { snackbar.showSnackbar(if (enabled) "Automatic .bcdv backup enabled." else "Automatic backup turned off.") }
                                            .onFailure { error -> snackbar.showSnackbar(error.message ?: "Could not update automatic backup.") }
                                    }
                                })
                                else -> HomeScreen(store, onGo = { if(store.canOpenPage(it)) store.page.value = it else scope.launch { snackbar.showSnackbar("This page is not available for your account.") } }, onOpenCalendar = openCalendar)
                            }
                        }
                        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth().align(Alignment.TopCenter), color = MaterialTheme.colorScheme.primary)
                      }
                    }
                }
        }

        if(moreOpen && signedIn!=null && !appLock.locked) {
            ModalBottomSheet(
                onDismissRequest = { moreOpen = false; profileDialog = false },
                sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
                containerColor = MaterialTheme.colorScheme.surface
            ) {
                Column(Modifier.fillMaxWidth().heightIn(max=(LocalConfiguration.current.screenHeightDp*.72f).dp).verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal=20.dp,vertical=12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                    Text("More", style = MaterialTheme.typography.headlineSmall)
                    val tools=buildList {
                        add("People Directory" to "users-round")
                        add("Reports" to "chart")
                        if (signedIn.role == "admin" || signedIn.role == "assistant") add("Task Review" to "clipboard-check")
                        add("Settings & Accounts" to "settings")
                    }.filter{store.canOpenPage(it.first)}
                    tools.forEach { (destination,icon) ->
                        TextButton(onClick={moreOpen=false;profileDialog=false;store.page.value=destination;if(destination=="Settings & Accounts"&&signedIn.role=="admin")scope.launch{store.loadUsers()}},modifier=Modifier.fillMaxWidth(),contentPadding=PaddingValues(horizontal=12.dp,vertical=12.dp)) {
                            Icon(MaterialSymbol(icon),null,Modifier.size(22.dp));Spacer(Modifier.width(12.dp));Text(destination,Modifier.weight(1f));Icon(MaterialSymbol("chevron-right"),null,Modifier.size(18.dp))
                        }
                    }
                    HorizontalDivider(color=MaterialTheme.colorScheme.outlineVariant)
                    ListItem(
                        headlineContent = { Text("Profile") },
                        leadingContent = { Avatar(signedIn.displayName, SchedulerSpacing.avatarSize, store.avatar.value) },
                        trailingContent = { Icon(MaterialSymbol("chevron-right"), null) },
                        modifier = Modifier.clip(MaterialTheme.shapes.medium).clickable {
                            moreOpen = false
                            profileDialog = true
                        },
                        colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                    )
                }
            }
        }
        if (profileDialog && signedIn != null && !appLock.locked) {
            ProfileSheet(
                user = signedIn,
                photo = store.avatar.value,
                onDismiss = { profileDialog = false },
                onSave = store::saveProfile,
                onSignOut = {
                    profileDialog = false
                    scope.launch { store.page.value = "Home"; store.signOut() }
                },
                onRequestPhoto = { profilePhotoPicker.launch("image/*") }
            )
        }
        if (!showSplash && !appLock.locked) {
                      store.availableUpdate.value?.let { update ->
                        AppUpdateDialog(
                            update = update,
                            downloading = store.updateDownloading.value,
                            progress = store.updateProgress.floatValue,
                            onUpdate = {
                                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O && !AppUpdater.canInstallPackages(context)) {
                                    installPermissionLauncher.launch(Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")))
                                } else scope.launch {
                                    runCatching { store.downloadAndInstallUpdate(context) }
                                        .onFailure { snackbar.showSnackbar(it.message ?: "Could not download the update.") }
                                }
                            },
                            error = store.updateError.value,
                            onLater = { store.dismissAppUpdate() }
                        )
                      }
        }
        if (!appLock.locked && assignmentTarget != null && store.canOpenPage("Manage Schedule")) {
            val (meeting, slot, schedule) = assignmentTarget!!
            val occupiedOnDate = schedule.meetings
                .filter { it.date == meeting.date }
                .flatMap { dayMeeting ->
                    dayMeeting.slots.filterNot { dayMeeting.type == meeting.type && it.key == slot.key && it.department == slot.department }
                }
                .mapNotNull { it.personId }
                .toSet()
            val candidates = schedule.people.filter { personEligible(it, meeting, slot) && it.id !in occupiedOnDate }
            AssignmentPickerSheet(
                meeting, slot, candidates,
                department = store.workspaceConfig?.departments?.firstOrNull { it.id == slot.department }?.label ?: deptLabel(slot.department),
                onDismiss = { assignmentTarget = null },
                onSelect = { person ->
                    val previousPerson = schedule.people.firstOrNull { it.id == slot.personId }
                    val canUndo = slot.personId != person?.id && (slot.personId == null || previousPerson != null)
                    store.assign(meeting, slot, person)
                    assignmentTarget = null
                    scope.launch {
                        if (canUndo) {
                            val result = snackbar.showSnackbar("Assignment saved.", actionLabel = "Undo", withDismissAction = true)
                            if (result == SnackbarResult.ActionPerformed) {
                                runCatching { store.assign(meeting, slot, previousPerson) }
                                    .onSuccess { snackbar.showSnackbar("Assignment restored.") }
                                    .onFailure { snackbar.showSnackbar(it.message ?: "Could not restore assignment.") }
                            }
                        } else snackbar.showSnackbar("Assignment saved.")
                    }
                }
            )
        }
        if (createAccountDialog && !appLock.locked) AccountCreateDialog(onDismiss = { createAccountDialog = false }, onCreate = { username, displayName, password, confirm, role, departments, actions -> store.createUser(username, displayName, password, confirm, role, departments, actions); snackbar.showSnackbar("Account created.") })
        confirmDelete?.takeIf { !appLock.locked }?.let { account -> AlertDialog(
            onDismissRequest = { confirmDelete = null },
            title = { Text("Delete account?") },
            text = { Text("Permanently delete ${account.displayName}'s account? This cannot be undone.") },
            confirmButton = { TextButton(onClick = { confirmDelete = null; scope.launch { try { store.deleteUser(account) } catch(e:Exception) { snackbar.showSnackbar(e.message ?: "Could not delete account") } } }) { Text("Delete", color=MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { confirmDelete = null }) { Text("Cancel") } }
        ) }
      }
    }
}

@Composable
internal fun PreviewBottomNavigation(
    page: String,
    moreOpen: Boolean,
    canOpen: (String) -> Boolean,
    onMore: () -> Unit,
    onNavigate: (String) -> Unit
) {
    if (WindowInsets.ime.getBottom(LocalDensity.current) > 0) return
    val compact = LocalConfiguration.current.screenHeightDp < 420
    val destinations = navigationDestinations(canOpen)
    val rows = if (LocalDensity.current.fontScale > 1.3f && LocalConfiguration.current.screenWidthDp < 600) destinations.chunked(3) else listOf(destinations)
    Box(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), contentAlignment = Alignment.Center) {
        Surface(Modifier.widthIn(max = 600.dp).fillMaxWidth(), shape = MaterialTheme.shapes.large,
            color = MaterialTheme.colorScheme.surfaceContainerHigh) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                rows.forEach { row ->
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) {
                        row.forEach { item ->
                            val selected = navigationSelected(item.page, page, moreOpen)
                            val interaction = remember(item.page) { MutableInteractionSource() }
                            val pressed by interaction.collectIsPressedAsState()
                            val scale by animateFloatAsState(
                                if (pressed) .94f else 1f,
                                SchedulerMotion.press(),
                                label = "navigation press"
                            )
                            Column(Modifier.weight(1f).clip(MaterialTheme.shapes.medium)
                                .testTag("nav-${item.page}")
                                .selectable(selected = selected, interactionSource = interaction, indication = null, role = Role.Tab,
                                    onClick = { if (item.page == "More") onMore() else onNavigate(item.page) })
                                .heightIn(min = 64.dp).padding(horizontal = 2.dp, vertical = 4.dp),
                                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Surface(
                                    Modifier.widthIn(max = 64.dp).fillMaxWidth().height(if (compact) 28.dp else 34.dp)
                                        .graphicsLayer(scaleX = scale, scaleY = scale),
                                    shape = CircleShape,
                                    color = if (selected) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent
                                ) {
                                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                                        Icon(MaterialSymbol(item.icon), null, Modifier.size(23.dp),
                                            tint = if (selected) MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                                Text(item.label, style = MaterialTheme.typography.labelMedium, letterSpacing = 0.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                    color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AppUpdateDialog(update: AppUpdate, downloading: Boolean, progress: Float, error: String?, onUpdate: ()->Unit, onLater: ()->Unit) {
    val maxHeight = (LocalConfiguration.current.screenHeightDp * .85f).dp
    SchedulerDialog(onDismissRequest={if(!downloading)onLater()}) {
        Card(Modifier.widthIn(max=480.dp).fillMaxWidth().heightIn(max=maxHeight),shape=MaterialTheme.shapes.extraLarge,colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(24.dp),verticalArrangement=Arrangement.spacedBy(14.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                    Surface(shape=CircleShape,color=MaterialTheme.colorScheme.primaryContainer) {
                        Icon(MaterialSymbol("system_update"),null,Modifier.padding(14.dp).size(30.dp),MaterialTheme.colorScheme.onPrimaryContainer)
                    }
                }
                Text("Update available",style = MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                Text("JW Task Scheduler · ${update.version}",style = MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
                HorizontalDivider(color=MaterialTheme.colorScheme.outlineVariant)
                Text("What's new",style = MaterialTheme.typography.bodyMedium,fontWeight=FontWeight.SemiBold)
                val notes=update.notes.lineSequence().map { it.trim().trimStart('#').trim().removePrefix("- ").removePrefix("* ").replace("**", "") }.filter { it.isNotBlank() }.toList()
                if(notes.isEmpty()) Text("The latest app improvements are ready to install.",style = MaterialTheme.typography.bodyMedium)
                notes.forEach { note ->
                    Row(verticalAlignment=Alignment.Top) {
                        Icon(MaterialSymbol("check_circle"),null,Modifier.padding(top=2.dp).size(17.dp),MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(9.dp)); Text(note,style = MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                if(downloading) {
                    LinearProgressIndicator(progress={progress},modifier=Modifier.fillMaxWidth())
                    Text("Downloading… ${(progress*100).toInt()}%",style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                }
                error?.let { Text(it,style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.error) }
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(onClick=onLater,enabled=!downloading,modifier=Modifier.weight(1f),contentPadding=PaddingValues(horizontal=12.dp,vertical=10.dp)) {
                        Icon(MaterialSymbol("schedule"),null,Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Later")
                    }
                    Button(onClick=onUpdate,enabled=!downloading,modifier=Modifier.weight(1f),contentPadding=PaddingValues(horizontal=12.dp,vertical=10.dp)) {
                        Icon(MaterialSymbol("download"),null,Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("Update")
                    }
                }
            }
        }
    }
}

@Composable
private fun LoadingSplashScreen() {
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = MaterialTheme.colorScheme.background,
        contentColor = MaterialTheme.colorScheme.onBackground
    ) {
        Column(
            Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(SchedulerSpacing.xxLarge),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.large, Alignment.CenterVertically)
        ) {
            SchedulerBrandMark(72.dp)
            Text(
                "JW Task Scheduler",
                style = MaterialTheme.typography.headlineSmall,
                textAlign = androidx.compose.ui.text.style.TextAlign.Center
            )
            SchedulerProgressIndicator(label = "Loading workspace")
        }
    }
}

@Composable
private fun WorkspaceModeScreen(onLocal: (String) -> Unit, onShared: () -> Unit) {
    var name by remember { mutableStateOf("") }
    var creating by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).verticalScroll(rememberScrollState()).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        SchedulerBrandMark(68.dp)
        Text("JW Task Scheduler", color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.padding(top = 14.dp))
        Text("Choose how your congregation stores its schedule", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 6.dp, bottom = 22.dp))
        Card(shape = MaterialTheme.shapes.medium, colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Local workspace", style = MaterialTheme.typography.titleLarge)
                Text("Keep schedules, people, and reviews on this device. Works offline. You can export a backup in Settings.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                if (creating) {
                    OutlinedTextField(name, { name = it }, label = { Text("Congregation name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Button(onClick = { onLocal(name.trim()) }, enabled = name.isNotBlank(), modifier = Modifier.fillMaxWidth().height(48.dp), shape = CircleShape, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 9.dp)) {
                        Icon(MaterialSymbol("database"), null, Modifier.size(19.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Create local workspace")
                    }
                } else {
                    OutlinedButton(onClick = { creating = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp), shape = CircleShape, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 9.dp)) {
                        Icon(MaterialSymbol("database"), null, Modifier.size(19.dp), tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(8.dp))
                        Text("Set up local workspace")
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Text("Shared workspace", style = MaterialTheme.typography.titleLarge)
                Text("Sign in to a shared workspace to sync this congregation across devices. Your administrator provides the account.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                FilledTonalButton(onClick = onShared, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp), shape = CircleShape, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 9.dp)) {
                    Icon(MaterialSymbol("cloud"), null, Modifier.size(19.dp), tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(8.dp))
                    Text("Connect shared workspace")
                }

            }
        }
    }
}
@Composable
private fun LoginScreen(loading: Boolean, error: String?, onLogin: (String, String) -> Unit, onBackToSetup: () -> Unit) {
    var username by remember { mutableStateOf("") }; var password by remember { mutableStateOf("") }
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).verticalScroll(rememberScrollState()).padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        SchedulerBrandMark(68.dp)
        Spacer(Modifier.height(15.dp)); Text("JW Task Scheduler", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurface)
        Spacer(Modifier.height(28.dp)); Card(shape = MaterialTheme.shapes.extraLarge, colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.padding(22.dp)) {
                Text("Welcome back", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.headlineSmall); Text("Sign in to your workspace", color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp, bottom = 20.dp))
                OutlinedTextField(username, { username = it }, label = { Text("Username") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(12.dp)); PasswordField(password, { password = it }, "Password", modifier=Modifier.fillMaxWidth())
                if (!error.isNullOrBlank()) Text(error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 10.dp))
                Spacer(Modifier.height(18.dp))
                Button(onClick = { onLogin(username, password) }, enabled = username.isNotBlank() && password.isNotBlank() && !loading, modifier = Modifier.fillMaxWidth().height(50.dp)) {
                    if (loading) SchedulerProgressIndicator(size = 18.dp, label = "Signing in")
                    else {
                        Icon(MaterialSymbol("log-in"), null, Modifier.size(19.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Sign In", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = onBackToSetup,
            enabled = !loading,
            shape = MaterialTheme.shapes.small,
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
        ) {
            Icon(MaterialSymbol("arrow-back"), null, Modifier.size(18.dp))
            Spacer(Modifier.width(7.dp))
            Text("Back to setup")
        }
    }
}

@Composable
private fun HomeScreen(store: AppStore, onGo: (String) -> Unit, onOpenCalendar: (LocalDate?) -> Unit) {
    val data = store.data.value.takeIf { store.dataMonth.value == store.month.value }
    val scope = rememberCoroutineScope()
    val today = LocalDate.now().toString()
    val next = data?.meetings?.firstOrNull { it.date >= today }
    val total = data?.meetings?.sumOf { it.slots.size } ?: 0
    val filled = data?.meetings?.sumOf { m -> m.slots.count { it.name != null } } ?: 0
    val greeting by produceState(initialValue = timeGreeting()) {
        while (true) { delay(60_000); value = timeGreeting() }
    }
    if (data == null) {
        Box(Modifier.fillMaxSize().padding(22.dp), contentAlignment = Alignment.Center) {
            if (store.loading.value) LoadingStatePanel("Loading your workspace", "Getting the latest schedule and congregation data.")
            else StatePanel("cloud-off", "Your schedule isn’t available", store.error.value ?: "Check your connection and try loading the workspace again.", isError = store.error.value != null, actionLabel = "Try again", onAction = { scope.launch { runCatching { store.load() } } })
        }
    } else Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = SchedulerSpacing.large, vertical = SchedulerSpacing.medium)) {
        Text(LocalDate.now().format(DateTimeFormatter.ofPattern("EEEE · MMMM d")).uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, letterSpacing = 1.2.sp)
        Text("$greeting, ${store.user.value?.displayName ?: ""}", style = MaterialTheme.typography.headlineLarge, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(top = 4.dp))
        SyncStatusRow(store)
        Spacer(Modifier.height(18.dp))
        if (store.canOpenPage("Schedule Calendar")) { if (next != null) Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer), shape = MaterialTheme.shapes.medium, onClick = { onOpenCalendar(null) }, modifier = Modifier.fillMaxWidth()) {
            Column(
                Modifier.padding(SchedulerSpacing.xLarge),
                verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.xSmall)
            ) {
                val contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                Text("Next meeting", style = MaterialTheme.typography.labelLarge, color = contentColor)
                Text("${meetingTitle(next)} Meeting", style = MaterialTheme.typography.headlineSmall, color = contentColor)
                Text("${friendlyDate(next.date)} · ${prettyTime(next.time)}", color = contentColor)
                Row(
                    Modifier.fillMaxWidth().padding(top = SchedulerSpacing.small),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("View calendar", style = MaterialTheme.typography.labelLarge, color = contentColor)
                    Icon(MaterialSymbol("chevron-right"), null, tint = contentColor)
                }
            }
        } else EmptyCard("No upcoming meetings found.") }
        val taskReviews = store.taskReviews.value
        val reviewable = remember(data, taskReviews, today) {
            val recorded = taskReviews.mapTo(HashSet()) { listOf(it.date, it.type, it.department, it.slotKey) }
            data.meetings.filter { it.date < today }.sumOf { meeting ->
                meeting.slots.count { slot ->
                    slot.personId != null && listOf(meeting.date, meeting.type, slot.department, slot.key.removePrefix("dept:")) !in recorded
                }
            }
        }
        if (store.canOpenPage("Reports") || store.user.value?.role=="admin") {
        SectionTitle("Task reviews", if (store.user.value?.role == "admin") "Review" else "${store.taskReviews.value.count { it.status == "completed" }} completed") { if (store.user.value?.role == "admin") onGo("Task Review") else onGo("Reports") }
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer, contentColor = MaterialTheme.colorScheme.onSecondaryContainer), shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(15.dp)) {
                Text(if (store.user.value?.role == "admin") "$reviewable past assignments need review" else "Verified service this month", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
                val reviewed = store.taskReviews.value.filter { it.status != "excused" }
                val completedCount = reviewed.count { it.status == "completed" }
                Text("$completedCount completed · ${store.month.value.format(DateTimeFormatter.ofPattern("MMMM yyyy"))}", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
                LinearProgressIndicator(progress = { if (reviewed.isEmpty()) 0f else completedCount.toFloat() / reviewed.size }, modifier = Modifier.fillMaxWidth().padding(top = 10.dp).height(6.dp).clip(CircleShape), color = MaterialTheme.colorScheme.primary, trackColor = MaterialTheme.colorScheme.surfaceContainerHigh)
            }
        }
        Spacer(Modifier.height(SchedulerSpacing.medium))
        TopPerformerCard(data?.people.orEmpty(), store)
        }
        if(store.canOpenPage("Schedule Calendar")) {
        SectionTitle("This Week", "Calendar") { onOpenCalendar(null) }
        data?.meetings?.filter { it.date >= today }?.take(3)?.forEach { m -> RowCard(title = "${meetingTitle(m)} · ${friendlyDate(m.date)}", subtitle = prettyTime(m.time)) { onOpenCalendar(runCatching { LocalDate.parse(m.date) }.getOrNull()) } }
        }
        Spacer(Modifier.height(18.dp))
    }

}

@Composable
private fun TopPerformerCard(people: List<Person>, store: AppStore) {
    val options = store.workspaceConfig?.departments?.filter { it.active }?.map { it.id to it.label }.orEmpty()
    var department by remember(options) { mutableStateOf(options.firstOrNull()?.first ?: "") }
    var swipeDirection by remember { mutableIntStateOf(1) }
    var loadingOverall by remember { mutableStateOf(store.allTaskReviews.value == null) }
    val departmentIndex = options.indexOfFirst { it.first == department }.coerceAtLeast(0)

    val history = store.allTaskReviews.value
    LaunchedEffect(history == null) {
        if (history == null) {
            loadingOverall = true
            try { store.loadAllTaskReviews() }
            catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled }
            catch (_: Exception) { /* Show the empty state if history is unavailable. */ }
            finally { loadingOverall = false }
        }
    }
    var bestByDepartment by remember { mutableStateOf<Map<String, Triple<Person, Int, Int>>?>(null) }
    LaunchedEffect(history, people) {
        val reviews = history
        val result = if (reviews == null) null else withContext(Dispatchers.Default) {
            val grouped = reviews.asSequence().filter { it.status != "excused" }.groupBy { it.department }
            grouped.mapNotNull { (departmentId, records) ->
                val byPerson = records.groupBy { it.performancePersonId() }
                val best = people.mapNotNull { person ->
                    val rows = byPerson[person.id].orEmpty()
                    if (rows.isEmpty()) null else {
                        val done = rows.count { it.status == "completed" }
                        Triple(person, done, done * 100 / rows.size)
                    }
                }.maxWithOrNull(compareBy<Triple<Person, Int, Int>> { it.second }.thenBy { it.third })
                best?.let { departmentId to it }
            }.toMap()
        }
        bestByDepartment = result
    }

    OutlinedCard(
        modifier = Modifier.pointerInput(options, department) {
            var drag = 0f
            detectHorizontalDragGestures(
                onHorizontalDrag = { change, amount -> drag += amount; change.consume() },
                onDragEnd = {
                    if (kotlin.math.abs(drag) > 48f && options.isNotEmpty()) {
                        val current = options.indexOfFirst { it.first == department }.coerceAtLeast(0)
                        swipeDirection = if (drag < 0f) 1 else -1
                        val next = (current + swipeDirection).coerceIn(0, options.lastIndex)
                        department = options[next].first
                    }
                    drag = 0f
                },
                onDragCancel = { drag = 0f }
            )
        },
        shape = MaterialTheme.shapes.medium,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(Modifier.fillMaxWidth().padding(13.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Top performer", modifier = Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                Text("Overall", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            AnimatedContent(
                targetState = department,
                transitionSpec = {
                    if (swipeDirection > 0) {
                        (slideInHorizontally(SchedulerMotion.spatial()) { it / 3 } + fadeIn(SchedulerMotion.enter())).togetherWith(slideOutHorizontally(SchedulerMotion.spatial()) { -it / 3 } + fadeOut(SchedulerMotion.exit()))
                    } else {
                        (slideInHorizontally(SchedulerMotion.spatial()) { -it / 3 } + fadeIn(SchedulerMotion.enter())).togetherWith(slideOutHorizontally(SchedulerMotion.spatial()) { it / 3 } + fadeOut(SchedulerMotion.exit()))
                    }
                },
                label = "top performer department"
            ) { activeDepartment ->
                val label = options.firstOrNull { it.first == activeDepartment }?.second ?: "Department"
                Column(Modifier.fillMaxWidth()) {
                    Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { if (departmentIndex > 0) { swipeDirection = -1; department = options[departmentIndex - 1].first } }, enabled = departmentIndex > 0, modifier = Modifier.size(48.dp).semantics { contentDescription = "Previous department" }) { Icon(MaterialSymbol("chevron-left"), null, Modifier.size(20.dp)) }
                        Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.primary, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                        IconButton(onClick = { if (departmentIndex < options.lastIndex) { swipeDirection = 1; department = options[departmentIndex + 1].first } }, enabled = departmentIndex < options.lastIndex, modifier = Modifier.size(48.dp).semantics { contentDescription = "Next department" }) { Icon(MaterialSymbol("chevron-right"), null, Modifier.size(20.dp)) }
                    }
                    val top = bestByDepartment?.get(activeDepartment)
                    if (loadingOverall || (history != null && bestByDepartment == null)) {
                        Row(
                            Modifier.padding(top = SchedulerSpacing.medium),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
                        ) {
                            SchedulerProgressIndicator(size = 18.dp, label = "Loading review history")
                            Text("Loading review history…", style = MaterialTheme.typography.bodySmall)
                        }
                    } else if (options.isEmpty() || top == null) {
                        Text(if (options.isEmpty()) "No departments configured" else "No reviewed assignments yet", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 13.dp))
                    } else Row(Modifier.fillMaxWidth().padding(top = 13.dp), verticalAlignment = Alignment.CenterVertically) {
                        LaunchedEffect(top.first.id, top.first.avatarUpdatedAt) { store.loadPersonPhoto(top.first) }
                        Box(Modifier.size(52.dp), contentAlignment = Alignment.BottomEnd) {
                            Avatar(top.first.name, 48.dp, store.personPhotos.value[top.first.id])
                            Box(Modifier.size(20.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary), contentAlignment = Alignment.Center) { Icon(MaterialSymbol("trophy"), null, tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(12.dp)) }
                        }
                        Column(Modifier.weight(1f).padding(start = 10.dp)) {
                            Text(top.first.name, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                            Text("$label · ${top.second} completed", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Text("${top.third}%", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

private fun timeGreeting(): String = when (LocalTime.now().hour) {
    in 5..11 -> "Good morning"
    in 12..17 -> "Good afternoon"
    else -> "Good evening"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ScheduleCalendarScreen(store: AppStore, onMonthSelected: (YearMonth) -> Unit) {
    val month = store.month.value
    val today = LocalDate.now()
    val schedule = store.data.value.takeIf { store.dataMonth.value == month }
    val meetingsByDate = remember(schedule, month) {
        schedule?.meetings.orEmpty().mapNotNull { meeting ->
            val date = runCatching { LocalDate.parse(meeting.date) }.getOrNull()
            date?.takeIf { YearMonth.from(it) == month }?.let { it to meeting }
        }.groupBy({ it.first }, { it.second })
    }
    var selectedDate by remember(month) {
        mutableStateOf(
            store.calendarRequestedDate.value?.takeIf { YearMonth.from(it) == month }
                ?: today.takeIf { YearMonth.from(it) == month }
                ?: month.atDay(1)
        )
    }
    var selectedMeetingType by remember(month) { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val calendarCells = remember(month) {
        buildList<LocalDate?> {
            repeat(month.atDay(1).dayOfWeek.value % 7) { add(null) }
            for (day in 1..month.lengthOfMonth()) add(month.atDay(day))
        }.chunked(7)
    }
    val requestedDate = store.calendarRequestedDate.value
    LaunchedEffect(requestedDate, month, schedule, store.error.value) {
        val requested = requestedDate ?: return@LaunchedEffect
        if (YearMonth.from(requested) != month) return@LaunchedEffect
        selectedDate = requested
        if (store.calendarShouldOpenDate.value && schedule == null && store.error.value == null) return@LaunchedEffect
        selectedMeetingType = if (store.calendarShouldOpenDate.value) meetingsByDate[requested]?.singleOrNull()?.type else null
        store.calendarRequestedDate.value = null
        store.calendarShouldOpenDate.value = false
    }

    val agenda = meetingsByDate[selectedDate].orEmpty()
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(SchedulerSpacing.large),
        verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.large)
    ) {
        SchedulerPeriodHeader(
            title = {
                Text(
                    month.format(DateTimeFormatter.ofPattern("MMMM yyyy")),
                    style = MaterialTheme.typography.titleMedium,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center
                )
            },
            previous = {
                IconButton(onClick = { onMonthSelected(month.minusMonths(1)) }) {
                    Icon(MaterialSymbol("chevron-left"), "Previous month")
                }
            },
            next = {
                IconButton(onClick = { onMonthSelected(month.plusMonths(1)) }) {
                    Icon(MaterialSymbol("chevron-right"), "Next month")
                }
            },
            reset = {
                TextButton(onClick = {
                    selectedMeetingType = null
                    if (YearMonth.from(today) == month) selectedDate = today
                    else onMonthSelected(YearMonth.from(today))
                }) { Text("Today") }
            }
        )
        Surface(color = MaterialTheme.colorScheme.surfaceContainerLow, shape = MaterialTheme.shapes.medium) {
            Column(Modifier.padding(vertical = SchedulerSpacing.small)) {
                Row(Modifier.fillMaxWidth()) {
                    listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat").forEach { day ->
                        Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
                            Text(day, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                Spacer(Modifier.height(SchedulerSpacing.small))
                calendarCells.forEach { week ->
                    Row(Modifier.fillMaxWidth()) {
                        repeat(7) { index ->
                            val date = week.getOrNull(index)
                            val modifier = Modifier.weight(1f).height(SchedulerSpacing.controlHeight)
                            if (date == null) {
                                Spacer(modifier)
                            } else {
                                CalendarDayCell(
                                    date, selectedDate == date, today == date,
                                    meetingsByDate[date].orEmpty().size, modifier
                                ) {
                                    selectedDate = date
                                    selectedMeetingType = null
                                }
                            }
                        }
                    }
                }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
            Text(
                selectedDate.format(DateTimeFormatter.ofPattern("EEEE, MMMM d")),
                style = MaterialTheme.typography.titleLarge
            )
            when {
                schedule == null && (store.loading.value || store.error.value == null) -> LinearProgressIndicator(Modifier.fillMaxWidth())
                schedule == null -> {
                    Text("Schedule unavailable", style = MaterialTheme.typography.bodyMedium)
                    TextButton(onClick = { scope.launch { runCatching { store.load() } } }) { Text("Try again") }
                }
                agenda.isEmpty() -> Text(
                    "No meetings scheduled",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                else -> agenda.forEach { meeting ->
                    val filled = meeting.slots.count { it.isAssigned() }
                    Surface(
                        onClick = { selectedMeetingType = meeting.type },
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.secondaryContainer
                    ) {
                        ListItem(
                            headlineContent = { Text(meetingTitle(meeting)) },
                            supportingContent = { Text("${prettyTime(meeting.time)} · $filled of ${meeting.slots.size} filled") },
                            trailingContent = { Icon(MaterialSymbol("chevron-right"), null) },
                            colors = ListItemDefaults.colors(
                                containerColor = Color.Transparent,
                                headlineColor = MaterialTheme.colorScheme.onSecondaryContainer,
                                supportingColor = MaterialTheme.colorScheme.onSecondaryContainer,
                                trailingIconColor = MaterialTheme.colorScheme.onSecondaryContainer
                            )
                        )
                    }
                }
            }
        }
    }

    agenda.firstOrNull { it.type == selectedMeetingType }?.let { meeting ->
        ModalBottomSheet(
            onDismissRequest = { selectedMeetingType = null },
            containerColor = MaterialTheme.colorScheme.surfaceContainerLow
        ) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(bottom = SchedulerSpacing.large)) {
                Column(
                    Modifier.padding(horizontal = SchedulerSpacing.xLarge).padding(bottom = SchedulerSpacing.medium),
                    verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.xSmall)
                ) {
                    Text(meetingTitle(meeting), style = MaterialTheme.typography.headlineSmall)
                    Text(
                        "${selectedDate.format(DateTimeFormatter.ofPattern("EEEE, MMMM d"))} · ${prettyTime(meeting.time)}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                if (meeting.slots.isEmpty()) {
                    Text("No assignments", Modifier.padding(horizontal = SchedulerSpacing.xLarge), style = MaterialTheme.typography.bodyMedium)
                }
                meeting.slots.forEachIndexed { index, slot ->
                    AssignmentListRow(
                        slot = slot,
                        showLeadingIcon = false,
                        trailing = if (slot.locked) ({ Icon(MaterialSymbol("lock-keyhole"), "Protected assignment") }) else null
                    )
                    if (index < meeting.slots.lastIndex) {
                        HorizontalDivider(Modifier.padding(horizontal = SchedulerSpacing.large))
                    }
                }
            }
        }
    }
}

@Composable
private fun CalendarDayCell(
    date: LocalDate,
    selected: Boolean,
    today: Boolean,
    meetingCount: Int,
    modifier: Modifier,
    onClick: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val dateLabel = date.format(DateTimeFormatter.ofPattern("EEEE, MMMM d, yyyy"))
    Column(
        modifier.clip(MaterialTheme.shapes.small).selectable(selected = selected, role = Role.Button, onClick = onClick)
            .semantics {
                contentDescription = if (today) "Today, $dateLabel" else dateLabel
                stateDescription = when (meetingCount) {
                    0 -> "No meetings"
                    1 -> "1 meeting"
                    else -> "$meetingCount meetings"
                }
            },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Surface(
            modifier = Modifier.size(32.dp),
            shape = CircleShape,
            color = if (selected) colors.primary else Color.Transparent,
            contentColor = if (selected) colors.onPrimary else colors.onSurface,
            border = if (today && !selected) androidx.compose.foundation.BorderStroke(1.dp, colors.primary) else null
        ) {
            Box(contentAlignment = Alignment.Center) {
                Text(date.dayOfMonth.toString(), style = MaterialTheme.typography.bodyMedium, maxLines = 1)
            }
        }
        Spacer(Modifier.height(2.dp))
        Box(Modifier.size(5.dp).clip(CircleShape).background(if (meetingCount > 0) colors.primary else Color.Transparent))
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ScheduleScreen(store: AppStore, onAssign: (Meeting, Slot, ScheduleData) -> Unit) {
    val today = LocalDate.now()
    val todayWeek = today.minusDays((today.dayOfWeek.value - 1).toLong())
    var weekStart by remember {
        mutableStateOf(if (store.month.value == YearMonth.from(today)) todayWeek else firstExportWeek(store.month.value))
    }
    val weekEnd = weekStart.plusDays(6)
    var weekPickerOpen by remember { mutableStateOf(false) }
    var departmentFilter by remember { mutableStateOf<String?>(null) }
    var openOnly by remember { mutableStateOf(false) }
    var expandedMeetings by remember(weekStart) { mutableStateOf<Set<String>>(emptySet()) }
    var retry by remember { mutableIntStateOf(0) }
    val currentSchedule = store.data.value
    val currentMonth = store.dataMonth.value
    val weekResult by key(weekStart, retry) {
        val weekState = remember { mutableStateOf<Result<List<Pair<YearMonth, ScheduleData>>>?>(null) }
        LaunchedEffect(currentSchedule, currentMonth) {
            val result = try {
                val months = listOf(YearMonth.from(weekStart), YearMonth.from(weekEnd)).distinct()
                Result.success(coroutineScope {
                    months.map { month ->
                        async { month to (currentSchedule?.takeIf { currentMonth == month } ?: store.loadMonthForExport(month)) }
                    }.awaitAll()
                })
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (failure: Exception) {
                Result.failure(failure)
            }
            weekState.value = result
        }
        weekState
    }
    val schedules = weekResult?.getOrNull().orEmpty()
    val allMeetings = schedules.flatMap { (month, schedule) ->
        schedule.meetings.mapNotNull { meeting ->
            val date = runCatching { LocalDate.parse(meeting.date) }.getOrNull()
            if (date != null && YearMonth.from(date) == month && date in weekStart..weekEnd) {
                Triple(date, meeting, schedule)
            } else null
        }
    }.sortedWith(compareBy({ it.first }, { it.second.time }))
    val departments = store.workspaceConfig?.departments.orEmpty().filter { it.active }.associate { it.id to it.label }
    val departmentOptions = departments + allMeetings.flatMap { it.second.slots }.map { it.department }
        .distinct().filterNot { it in departments }.associateWith(::deptLabel)
    val activeFilter = departmentFilter?.takeIf { it in departmentOptions }
    val meetingsWithSlots = allMeetings.mapNotNull { (_, meeting, schedule) ->
        val slots = meeting.slots.filter { activeFilter == null || it.department == activeFilter }
        if (slots.isEmpty() && activeFilter != null) null else meeting.copy(slots = slots) to schedule
    }
    val slots = meetingsWithSlots.flatMap { it.first.slots }
    val filled = slots.count { it.isAssigned() }
    val rows = meetingsWithSlots.filter { (meeting, _) -> !openOnly || meeting.slots.any { !it.isAssigned() } }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(SchedulerSpacing.large),
        verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)
    ) {
        item {
            SchedulerPeriodHeader(
                title = {
                    TextButton(onClick = { weekPickerOpen = true }) {
                        val start = weekStart.format(DateTimeFormatter.ofPattern(if (weekStart.year == weekEnd.year) "MMM d" else "MMM d, yyyy"))
                        val end = weekEnd.format(DateTimeFormatter.ofPattern("MMM d, yyyy"))
                        Text("$start – $end", textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                    }
                },
                previous = { IconButton(onClick = { weekStart = weekStart.minusWeeks(1) }) { Icon(MaterialSymbol("chevron-left"), "Previous week") } },
                next = { IconButton(onClick = { weekStart = weekStart.plusWeeks(1) }) { Icon(MaterialSymbol("chevron-right"), "Next week") } },
                reset = { TextButton(onClick = { weekStart = todayWeek }, enabled = weekStart != todayWeek) { Text("This week") } }
            )
        }
        item {
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
            ) {
                FilterChip(selected = openOnly, onClick = { openOnly = !openOnly }, label = { Text("Open only") })
                if (departmentOptions.isNotEmpty()) {
                    FilterChip(selected = activeFilter == null, onClick = { departmentFilter = null }, label = { Text("All departments") })
                    departmentOptions.forEach { (id, label) ->
                        FilterChip(selected = activeFilter == id, onClick = { departmentFilter = id }, label = { Text(label) })
                    }
                }
            }
        }
        if (slots.isNotEmpty()) item {
            Column(verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                Text("$filled of ${slots.size} assignments filled", style = MaterialTheme.typography.titleSmall)
                LinearProgressIndicator(progress = { filled.toFloat() / slots.size }, modifier = Modifier.fillMaxWidth())
            }
        }
        when {
            weekResult == null -> item { LoadingStatePanel("Loading schedule", "Getting meetings for the selected week.") }
            weekResult?.isFailure == true -> item {
                StatePanel("cloud-off", "Couldn’t load the schedule", weekResult?.exceptionOrNull()?.message ?: "Try loading the week again.",
                    isError = true, actionLabel = "Try again", onAction = { retry++ })
            }
            rows.isEmpty() -> item {
                Text(
                    when {
                        allMeetings.isEmpty() -> "No meetings scheduled this week"
                        meetingsWithSlots.isEmpty() -> "No assignments for this department"
                        else -> "No open assignments"
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            else -> items(rows, key = { (meeting, _) -> "${meeting.date}|${meeting.type}" }) { (meeting, schedule) ->
                val key = "${meeting.date}|${meeting.type}"
                WeeklyMeetingCard(
                    meeting, expanded = key in expandedMeetings, openOnly = openOnly,
                    canEdit = { canEditSlot(store.user.value, it) },
                    onToggle = { expandedMeetings = if (key in expandedMeetings) expandedMeetings - key else expandedMeetings + key },
                    onAssign = { selected, slot -> onAssign(selected, slot, schedule) }
                )
            }
        }
    }

    if (weekPickerOpen) {
        val dayMillis = 86_400_000L
        val datePicker = rememberDatePickerState(initialSelectedDateMillis = weekStart.toEpochDay() * dayMillis)
        DatePickerDialog(
            onDismissRequest = { weekPickerOpen = false },
            confirmButton = {
                TextButton(enabled = datePicker.selectedDateMillis != null, onClick = {
                    datePicker.selectedDateMillis?.let { millis ->
                        val date = LocalDate.ofEpochDay(Math.floorDiv(millis, dayMillis))
                        weekStart = date.minusDays((date.dayOfWeek.value - 1).toLong())
                    }
                    weekPickerOpen = false
                }) { Text("Select week") }
            },
            dismissButton = { TextButton(onClick = { weekPickerOpen = false }) { Text("Cancel") } }
        ) {
            DatePicker(state = datePicker, title = { Text("Choose a date in the week", Modifier.padding(SchedulerSpacing.large)) })
        }
    }
}

private fun firstSunday(month: YearMonth): LocalDate {
    val first = month.atDay(1)
    return first.minusDays((first.dayOfWeek.value % 7).toLong())
}

@Composable
private fun WeeklyMeetingCard(meeting: Meeting, expanded: Boolean, openOnly: Boolean, canEdit: (String) -> Boolean, onToggle: () -> Unit, onAssign: (Meeting, Slot) -> Unit) {
    val visibleSlots = if (openOnly) meeting.slots.filter { !it.isAssigned() } else meeting.slots
    OutlinedCard(shape = MaterialTheme.shapes.medium) {
        val openCount = meeting.slots.count { !it.isAssigned() }
        MeetingSummaryRow(meeting, highlighted = expanded, onClick = onToggle, supportingText = "${prettyTime(meeting.time)} · $openCount open") {
            Icon(MaterialSymbol(if (expanded) "chevron-up" else "chevron-down"), if (expanded) "Collapse meeting" else "Expand meeting")
        }
        if (expanded && visibleSlots.isEmpty()) {
            ListItem(headlineContent = { Text("No assignments") })
        }
        if (expanded) visibleSlots.forEachIndexed { index, slot ->
            val action = if (canEdit(slot.department) && !slot.locked) {
                if (slot.isAssigned()) "Change" else "Assign"
            } else null
            AssignmentListRow(
                slot = slot,
                showLeadingIcon = false,
                onClick = action?.let { { onAssign(meeting, slot) } },
                trailing = when {
                    slot.locked -> ({ Icon(MaterialSymbol("lock-keyhole"), "Protected") })
                    action != null -> ({ Text(action, color = MaterialTheme.colorScheme.primary) })
                    else -> null
                }
            )
            if (index < visibleSlots.lastIndex) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        }
    }
}

@Composable
private fun MeetingSummaryRow(
    meeting: Meeting,
    highlighted: Boolean,
    onClick: (() -> Unit)? = null,
    supportingText: String,
    trailing: (@Composable () -> Unit)? = null
) {
    ListItem(
        headlineContent = { Text("${meetingTitle(meeting)}, ${friendlyDate(meeting.date)}") },
        supportingContent = { Text(supportingText) },
        trailingContent = trailing,
        modifier = if (onClick == null) Modifier else Modifier.clickable(onClick = onClick),
        colors = ListItemDefaults.colors(
            containerColor = if (highlighted) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surfaceContainer,
            headlineColor = if (highlighted) MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.onSurface
        )
    )
}

@Composable
private fun AssignmentListRow(
    slot: Slot,
    onClick: (() -> Unit)? = null,
    showLeadingIcon: Boolean = true,
    trailing: (@Composable () -> Unit)? = null
) {
    ListItem(
        headlineContent = { Text(slot.label) },
        supportingContent = { Text(slot.name ?: if (slot.isAssigned()) "Assigned member" else "Unassigned") },
        leadingContent = if (showLeadingIcon) ({ Icon(MaterialSymbol(slotIcon(slot)), null) }) else null,
        trailingContent = trailing,
        modifier = if (onClick == null) Modifier else Modifier.clickable(onClick = onClick)
    )
}

@Composable
private fun PeopleScreen(store: AppStore) {
    val scope = rememberCoroutineScope()
    val historyReviews = store.allTaskReviews.value ?: store.taskReviews.value
    val currentData = store.data.value.takeIf { store.dataMonth.value == store.month.value }
    val people = currentData?.people.orEmpty()
    LaunchedEffect(store.month.value) { if (store.dataMonth.value != store.month.value) runCatching { store.load() } }
    val admin = store.user.value?.role == "admin"
    var query by remember { mutableStateOf("") }; var filter by remember { mutableStateOf("All statuses") }
    var editorOpen by remember { mutableStateOf(false) }; var editingPerson by remember { mutableStateOf<Person?>(null) }
    val shown = remember(people, query, filter) {
        people.filter { it.name.contains(query, true) && (filter == "All statuses" || if (filter == "Active") it.status == "active" else it.status != "active") }
    }
    Column(
        Modifier.fillMaxSize().padding(horizontal = SchedulerSpacing.large),
        verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
    ) {
        BoxWithConstraints(Modifier.fillMaxWidth().padding(top = SchedulerSpacing.medium)) {
            val stack = maxWidth < 320.dp || LocalDensity.current.fontScale > 1.2f
            val summary: @Composable () -> Unit = {
                Text("${people.size} personnel", style = MaterialTheme.typography.titleMedium)
                Text(workspaceGroupSummary(store.workspaceConfig?.groupCount), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            val add: @Composable () -> Unit = {
                if (admin) FilledTonalButton(onClick = { editingPerson = null; editorOpen = true }) {
                    Icon(MaterialSymbol("user-plus"), null, Modifier.size(18.dp))
                    Spacer(Modifier.width(SchedulerSpacing.small))
                    Text("Add person")
                }
            }
            if (stack) Column {
                summary()
                Box(Modifier.align(Alignment.End)) { add() }
            } else Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                Column(Modifier.weight(1f)) { summary() }
                add()
            }
        }
        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            label = { Text("Search people") },
            leadingIcon = { Icon(MaterialSymbol("search"), null) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
        ) {
            listOf("All statuses", "Active", "Inactive / unavailable").forEach { label ->
                FilterChip(selected = filter == label, onClick = { filter = label }, label = { Text(label) })
            }
        }
        when {
            currentData == null && store.loading.value -> Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { LoadingStatePanel("Loading directory", "Getting personnel and group information.") }
            currentData == null -> Box(Modifier.weight(1f).fillMaxWidth().padding(SchedulerSpacing.xLarge), contentAlignment = Alignment.Center) { StatePanel("cloud-off", "Directory unavailable", store.error.value ?: "Check your connection and try again.", isError = true, actionLabel = "Try again", onAction = { scope.launch { runCatching { store.load() } } }) }
            shown.isEmpty() -> Box(Modifier.weight(1f).fillMaxWidth().padding(SchedulerSpacing.xLarge), contentAlignment = Alignment.Center) { StatePanel(if (people.isEmpty()) "groups" else "search", if (people.isEmpty()) "No personnel yet" else "No matching people", if (people.isEmpty()) "Add congregation members to make them available for scheduling." else "Try another name or status filter.", actionLabel = if (query.isNotBlank() || filter != "All statuses") "Clear filters" else null, onAction = { query = ""; filter = "All statuses" }) }
            else -> LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.xSmall), contentPadding = PaddingValues(bottom = SchedulerSpacing.large)) {
                items(shown, key = { it.id }) { person ->
                    LaunchedEffect(person.id, person.avatarUpdatedAt) { store.loadPersonPhoto(person) }
                    val status = person.status.replaceFirstChar(Char::uppercase)
                    val details = listOfNotNull(
                        "Group ${person.group}",
                        status,
                        "Thursday exempt".takeIf { person.noThursday },
                        person.eligibleSummary(store.workspaceConfig).takeIf { it.isNotBlank() }
                    ).joinToString(" · ")
                    RowCard(
                        title = person.name,
                        subtitle = details,
                        photoName = person.name,
                        photo = store.personPhotos.value[person.id],
                        onClick = if (admin) ({ editingPerson = person; editorOpen = true }) else null
                    )
                }
            }
        }
    }
    if (editorOpen && admin) {
        LaunchedEffect(editingPerson?.id) {
            if (editingPerson != null) {
                try { store.loadAllTaskReviews() }
                catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled }
                catch (_: Exception) { /* Keep showing the month already loaded. */ }
            }
        }
        val personId = editingPerson?.id
        var personHistory by remember { mutableStateOf(emptyList<TaskReview>()) }
        LaunchedEffect(personId, historyReviews) {
            val result = if (personId == null) emptyList() else withContext(Dispatchers.Default) {
                historyReviews.filter { it.belongsToPersonHistory(personId) }.sortedByDescending { it.date }
            }
            personHistory = result
        }
        PersonEditorDialog(
            localConfig = store.workspaceConfig,
            person = editingPerson,
            photo = editingPerson?.let { store.personPhotos.value[it.id] },
            completedTasks = personHistory,
            completedMonth = store.month.value,
            onDismiss = { editorOpen = false },
            onSave = { person -> store.savePerson(person) },
            onDelete = { id -> store.deletePerson(id) },
            onPhotoSelected = { id, uri -> store.savePersonPhoto(id, uri) },
            onRemovePhoto = { id -> store.removePersonPhoto(id) }
        )
    }
}

@Composable
internal fun PersonEditorDialog(localConfig: LocalWorkspaceConfig?, person: Person?, photo: ImageBitmap?, completedTasks: List<TaskReview>, completedMonth: YearMonth, onDismiss: () -> Unit, onSave: suspend (Person) -> Unit, onDelete: suspend (String) -> Unit, onPhotoSelected: suspend (String, Uri) -> Unit, onRemovePhoto: suspend (String) -> Unit) {
    val isNew = person == null
    var name by remember(person?.id) { mutableStateOf(person?.name ?: "") }
    val groupCount = (localConfig?.groupCount ?: 0).coerceAtLeast(0)
    var group by remember(person?.id, localConfig?.groupCount) { mutableIntStateOf(person?.group ?: 1) }
    var customDepartments by remember(person?.id, localConfig) { mutableStateOf(person?.customDepartmentIds ?: emptySet()) }
    var status by remember(person?.id) { mutableStateOf(person?.status ?: "active") }
    var noThursday by remember(person?.id) { mutableStateOf(person?.noThursday ?: false) }
    var mic by remember(person?.id) { mutableStateOf(person?.mic ?: false) }
    var audio by remember(person?.id) { mutableStateOf(person?.audio ?: false) }
    var video by remember(person?.id) { mutableStateOf(person?.video ?: false) }
    var platform by remember(person?.id) { mutableStateOf(person?.platform ?: false) }
    var groupPickerOpen by remember(person?.id) { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }; var error by remember { mutableStateOf<String?>(null) }; var confirmDelete by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    var photoBusy by remember { mutableStateOf(false) }
    var photoError by remember { mutableStateOf<String?>(null) }
    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null && person != null) scope.launch { photoBusy = true; try { onPhotoSelected(person.id, uri); photoError = null } catch (e: Exception) { photoError = e.message ?: "Could not upload photo." } finally { photoBusy = false } }
    }
    val scrollWholeForm = LocalConfiguration.current.screenHeightDp < 420 || LocalDensity.current.fontScale > 1.3f
    val formScroll = rememberScrollState()
    val fieldsScroll = rememberScrollState()
    SchedulerDialog(onDismissRequest = { if (!saving) onDismiss() }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxWidth().heightIn(max = 680.dp), shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
            Column(if (scrollWholeForm) Modifier.verticalScroll(formScroll) else Modifier) {
                Text(
                    if (isNew) "Add person" else "Personnel profile",
                    style = MaterialTheme.typography.headlineSmall,
                    modifier = Modifier.padding(horizontal = SchedulerSpacing.xxLarge, vertical = SchedulerSpacing.large)
                )
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Column((if (scrollWholeForm) Modifier else Modifier.weight(1f, fill = false).verticalScroll(fieldsScroll)).fillMaxWidth().padding(horizontal = SchedulerSpacing.xxLarge, vertical = SchedulerSpacing.large), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.large)) {
                    if (!isNew) {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Avatar(name, SchedulerSpacing.rowMinimumHeight, photo)
                            Column(Modifier.weight(1f).padding(start = SchedulerSpacing.medium)) {
                                Text("Profile photo", style = MaterialTheme.typography.titleSmall)
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.xSmall), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.xSmall)) {
                                    TextButton(onClick = { photoPicker.launch("image/*") }, enabled = !photoBusy) { Text(if (photo == null) "Add photo" else "Change photo") }
                                    if (photo != null) TextButton(colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error), onClick = { scope.launch { photoBusy = true; try { person?.let { onRemovePhoto(it.id) }; photoError = null } catch (e: Exception) { photoError = e.message ?: "Could not remove photo." } finally { photoBusy = false } } }, enabled = !photoBusy) { Text("Remove") }
                                }
                            }
                            if (photoBusy) SchedulerProgressIndicator(size = SchedulerSpacing.iconSize, label = "Updating profile photo")
                        }
                        photoError?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
                        OutlinedCard {
                            ListItem(
                                headlineContent = { Text("Task history") },
                                supportingContent = { Text(if (completedTasks.isEmpty()) "No reviewed tasks yet" else "All reviewed assignments") },
                                trailingContent = { Text(completedTasks.size.toString(), style = MaterialTheme.typography.titleMedium) },
                                colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                            )
                            completedTasks.take(4).forEach { task ->
                                HorizontalDivider(Modifier.padding(horizontal = SchedulerSpacing.large))
                                ListItem(
                                    headlineContent = { Text(taskSlotLabel(task.slotKey)) },
                                    supportingContent = { Text("${task.displayStatusFor(person?.id.orEmpty())} · ${friendlyDate(task.date)}") },
                                    colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                                )
                            }
                            if (completedTasks.size > 4) {
                                Text(
                                    "+${completedTasks.size - 4} more history items",
                                    style = MaterialTheme.typography.labelMedium,
                                    modifier = Modifier.padding(SchedulerSpacing.large)
                                )
                            }
                        }
                    }
                    OutlinedTextField(
                        value = name,
                        onValueChange = { name = it; error = null },
                        label = { Text("Full name") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        isError = error != null && name.trim().length < 2
                    )
                    Surface(
                        onClick = { groupPickerOpen = true },
                        enabled = groupCount > 0,
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surfaceContainer
                    ) {
                        ListItem(
                            headlineContent = { Text(if (groupCount == 0) "Groups not configured" else "Group $group") },
                            supportingContent = {
                                Text(if (groupCount == 0) "Configure groups in Workspace settings first." else groupAvailability(group, noThursday, localConfig))
                            },
                            trailingContent = if (groupCount > 0) ({ Icon(MaterialSymbol("chevron-right"), null) }) else null,
                            colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                        )
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.xSmall)) {
                        Text("Departments & roles", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        if (localConfig != null) {
                            localConfig.departments.filter { it.active }.forEach { dept ->
                                val checked = when (dept.id) { "mic" -> mic; "av" -> audio || video; "attendant" -> platform; else -> dept.id in customDepartments }
                                PersonRoleToggle(dept.label, checked) { enabled ->
                                    when (dept.id) { "mic" -> mic = enabled; "av" -> { audio = enabled; video = enabled }; "attendant" -> platform = enabled; else -> customDepartments = if (enabled) customDepartments + dept.id else customDepartments - dept.id }
                                }
                            }
                        } else {
                            PersonRoleToggle("Mic Men", mic) { mic = it }
                            PersonRoleToggle("Audio Operator", audio) { audio = it }
                            PersonRoleToggle("Video Operator", video) { video = it }
                            PersonRoleToggle("Platform", platform) { platform = it }
                        }
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.xSmall)) {
                        Text("Status", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                            listOf("active" to "Active", "inactive" to "Inactive", "unavailable" to "Unavailable").forEach { (key, label) -> FilterChip(selected = status == key, onClick = { status = key }, label = { Text(label) }) }
                        }
                    }
                    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surfaceContainer) {
                        ListItem(
                            headlineContent = { Text("Exempt from Thursday assignments") },
                            supportingContent = { Text("Applies to all departments") },
                            trailingContent = { Switch(checked = noThursday, onCheckedChange = null) },
                            modifier = Modifier.toggleable(value = noThursday, role = Role.Switch, onValueChange = { noThursday = it }),
                            colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                        )
                    }
                    error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
                    if (!isNew) {
                        HorizontalDivider()
                        TextButton(
                            onClick = { confirmDelete = true }, enabled = !saving,
                            colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)
                        ) { Text("Delete person") }
                    }
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                SchedulerDialogActions(Modifier.padding(horizontal = SchedulerSpacing.large, vertical = SchedulerSpacing.small)) {
                    TextButton(onClick = onDismiss, enabled = !saving) { Text("Cancel") }
                    Button(onClick = {
                        val updated = Person(person?.id ?: "", name.trim(), group, status, noThursday, mic, audio, video, platform,
                            person?.gate ?: false, person?.remarks.orEmpty(), person?.allowDuplicate ?: false, person?.ignoreMeetingConflict ?: false,
                            person?.neverAutoAssign ?: false, person?.assignmentPriority ?: "normal", person?.avatarUpdatedAt, customDepartments)
                        when {
                            groupCount == 0 -> error = "Set up at least one group in Workspace settings before adding personnel."
                            group !in workspaceGroupNumbers(groupCount) -> error = "Choose a group from the current Workspace setup."
                            name.trim().length < 2 -> error = "Enter a name with at least 2 characters."
                            !mic && !audio && !video && !platform && customDepartments.isEmpty() -> error = "Select at least one department role."
                            else -> { saving = true; error = null; scope.launch { try { onSave(updated); onDismiss() } catch (e: Exception) { error = e.message ?: "Could not save person." } finally { saving = false } } }
                        }
                    }, enabled = !saving) {
                        if (saving) SchedulerProgressIndicator(size = SchedulerSpacing.iconSize, label = "Saving person") else Text(if (isNew) "Add person" else "Save changes")
                    }
                }
            }
        }
    }
    if (groupPickerOpen && groupCount > 0) GroupPickerDialog(selected = group, groupCount = groupCount, onDismiss = { groupPickerOpen = false }, onSelect = { group = it; groupPickerOpen = false })
    if (confirmDelete && person != null) AlertDialog(
        onDismissRequest = { confirmDelete = false },
        title = { Text("Delete ${person.name}?") },
        text = { Text("This removes the person from the directory. Existing assignments for this person will become unassigned.") },
        confirmButton = { TextButton(onClick = { saving = true; scope.launch { try { onDelete(person.id); confirmDelete = false; onDismiss() } catch (e: Exception) { error = e.message ?: "Could not delete person."; confirmDelete = false } finally { saving = false } } }) { Text("Delete", color = MaterialTheme.colorScheme.error) } },
        dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Cancel") } }
    )
}

@Composable
private fun GroupPickerDialog(selected: Int, groupCount: Int, onDismiss: () -> Unit, onSelect: (Int) -> Unit) {
    SchedulerDialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier.fillMaxWidth().heightIn(max = 560.dp),
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surfaceContainerHigh
        ) {
            Column {
                Text(
                    "Choose a group",
                    style = MaterialTheme.typography.headlineSmall,
                    modifier = Modifier.padding(SchedulerSpacing.xxLarge)
                )
                LazyColumn(Modifier.weight(1f, fill = false).selectableGroup()) {
                    items(workspaceGroupNumbers(groupCount).toList(), key = { it }) { number ->
                        SchedulerChoiceRow("Group $number", number == selected, onClick = { onSelect(number) })
                    }
                }
                SchedulerDialogActions(Modifier.padding(horizontal = SchedulerSpacing.large, vertical = SchedulerSpacing.small)) {
                    TextButton(onClick = onDismiss) { Text("Cancel") }
                }
            }
        }
    }
}

private fun groupAvailability(group: Int, noThursday: Boolean, config: LocalWorkspaceConfig?): String {
    val labels=config?.meetings.orEmpty().filter { it.active && group in it.eligibleGroups && !(noThursday && it.dayOfWeek==4) }.map { it.label }.distinct()
    return if(labels.isEmpty()) "No eligible meeting days" else labels.joinToString(" · ")
}

@Composable
private fun PersonRoleToggle(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    ListItem(
        headlineContent = { Text(label) },
        leadingContent = { Checkbox(checked = checked, onCheckedChange = null) },
        modifier = Modifier.fillMaxWidth().toggleable(value = checked, role = Role.Checkbox, onValueChange = onChange),
        colors = ListItemDefaults.colors(containerColor = Color.Transparent)
    )
}

@Composable
private fun SchedulerChoiceRow(
    label: String,
    selected: Boolean,
    supportingContent: @Composable (() -> Unit)? = null,
    leadingContent: @Composable (() -> Unit)? = null,
    onClick: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    ListItem(
        headlineContent = { Text(label) },
        supportingContent = supportingContent,
        leadingContent = leadingContent,
        trailingContent = { RadioButton(selected = selected, onClick = null) },
        modifier = Modifier.fillMaxWidth().selectable(selected = selected, role = Role.RadioButton, onClick = onClick),
        colors = ListItemDefaults.colors(
            containerColor = if (selected) colors.secondaryContainer else Color.Transparent,
            headlineColor = if (selected) colors.onSecondaryContainer else colors.onSurface,
            supportingColor = if (selected) colors.onSecondaryContainer else colors.onSurfaceVariant
        )
    )
}

@Composable
private fun TaskReviewScreen(store: AppStore, onViewTopPerformers: () -> Unit, onReview: suspend (Meeting, Slot, String, Person?, String?) -> Unit) {
    val scope = rememberCoroutineScope()
    var weekStart by remember { mutableStateOf(LocalDate.now().minusDays((LocalDate.now().dayOfWeek.value - 1).toLong())) }
    var meetings by remember { mutableStateOf<List<Meeting>>(emptyList()) }
    var reviews by remember { mutableStateOf<List<TaskReview>>(emptyList()) }
    var selected by remember { mutableStateOf<Pair<Meeting, Slot>?>(null) }
    var substituteChoice by remember { mutableStateOf<Triple<Meeting, Slot, String>?>(null) }
    var selectedSubstituteId by remember { mutableStateOf<String?>(null) }
    var pendingOriginalStatus by remember { mutableStateOf<String?>(null) }
    var expanded by remember(weekStart) { mutableStateOf<Set<String>>(emptySet()) }
    var loading by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf(false) }
    var refresh by remember { mutableIntStateOf(0) }
    val weekEnd = weekStart.plusDays(6)
    val weekLabel = "${weekStart.format(DateTimeFormatter.ofPattern("MMM d"))} – ${weekEnd.format(DateTimeFormatter.ofPattern("MMM d, yyyy"))}"
    val statusBySlot = remember(reviews) { reviews.associateBy { "${it.date}|${it.type}|${it.department}|${it.slotKey}" } }
    LaunchedEffect(weekStart, refresh) {
        loading = true
        try {
            val result = store.loadReviewRange(weekStart, weekEnd)
            meetings = result.first.filter { it.date <= LocalDate.now().toString() && it.slots.any { slot -> slot.personId != null } }.sortedWith(compareBy({ it.date }, { mapOf("thursday" to 0, "saturday" to 1, "sunday" to 2)[it.type] ?: 9 }))
            reviews = result.second
            loadError = false
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (_: Exception) { meetings = emptyList(); reviews = emptyList(); loadError = true }
        finally { loading = false }
    }
    Column(Modifier.fillMaxSize()) {
        Column(
            Modifier.fillMaxWidth().padding(SchedulerSpacing.large),
            verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
        ) {
            Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surfaceContainerLow) {
                SchedulerPeriodHeader(
                    title = { Text(weekLabel, style = MaterialTheme.typography.titleMedium, textAlign = androidx.compose.ui.text.style.TextAlign.Center) },
                    previous = {
                        IconButton(onClick = { weekStart = weekStart.minusDays(7) }) {
                            Icon(MaterialSymbol("chevron-left"), "Previous week")
                        }
                    },
                    next = {
                        IconButton(
                            onClick = { weekStart = weekStart.plusDays(7) },
                            enabled = weekStart.plusDays(7) <= LocalDate.now()
                        ) { Icon(MaterialSymbol("chevron-right"), "Next week") }
                    },
                    reset = {}
                )
            }
            TextButton(onClick = onViewTopPerformers, modifier = Modifier.align(Alignment.End)) {
                Text("View top performers")
            }
        }
        if (loading) Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { LoadingStatePanel("Loading weekly review", "Checking assigned tasks and review status.") }
        else if (loadError) Box(Modifier.weight(1f).fillMaxWidth().padding(SchedulerSpacing.xLarge), contentAlignment = Alignment.Center) { StatePanel("cloud-off", "Couldn’t load this week", "Check your connection, then retry the weekly review.", isError = true, actionLabel = "Try again", onAction = { refresh++ }) }
        else if (meetings.isEmpty()) Box(Modifier.weight(1f).fillMaxWidth().padding(SchedulerSpacing.xLarge), contentAlignment = Alignment.Center) { StatePanel("calendar-days", "No meetings to review yet", "Assigned tasks appear here on or after the meeting day.") }
        else if (meetings.none { meeting -> meeting.slots.any { it.personId != null && statusBySlot["${meeting.date}|${meeting.type}|${it.department}|${it.key.removePrefix("dept:")}"] == null } }) {
            Box(Modifier.weight(1f).fillMaxWidth().padding(SchedulerSpacing.xLarge), contentAlignment = Alignment.Center) { StatePanel("task-alt", "No weekly tasks to review", "All assigned tasks for this week have been reviewed.") }
        }
        else LazyColumn(contentPadding = PaddingValues(horizontal = SchedulerSpacing.large, vertical = SchedulerSpacing.small), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)) {
            items(meetings, key = { "${it.date}|${it.type}" }) { meeting ->
                val assigned = meeting.slots.filter { it.personId != null }
                val reviewed = assigned.count { slot -> statusBySlot["${meeting.date}|${meeting.type}|${slot.department}|${slot.key.removePrefix("dept:")}"] != null }
                val key = "${meeting.date}|${meeting.type}"
                val isExpanded = key in expanded
                OutlinedCard(Modifier.fillMaxWidth()) {
                    ListItem(
                        headlineContent = { Text("${meetingTitle(meeting)}, ${friendlyDate(meeting.date)}") },
                        supportingContent = { Text("${prettyTime(meeting.time)} · $reviewed of ${assigned.size} reviewed") },
                        trailingContent = { Icon(MaterialSymbol(if (isExpanded) "chevron-up" else "chevron-down"), null) },
                        modifier = Modifier.clickable(role = Role.Button) {
                            expanded = if (isExpanded) expanded - key else expanded + key
                        }.semantics { stateDescription = if (isExpanded) "Expanded" else "Collapsed" },
                        colors = ListItemDefaults.colors(
                            containerColor = if (isExpanded) MaterialTheme.colorScheme.surfaceContainerHigh else MaterialTheme.colorScheme.surfaceContainerLow
                        )
                    )
                    if (isExpanded) assigned.forEach { slot ->
                        val review = statusBySlot["${meeting.date}|${meeting.type}|${slot.department}|${slot.key.removePrefix("dept:")}"]
                        HorizontalDivider(Modifier.padding(horizontal = SchedulerSpacing.large))
                        ListItem(
                            headlineContent = { Text(slot.label) },
                            supportingContent = {
                                Text(buildList {
                                    add(slot.name ?: "Assigned personnel")
                                    review?.substitutePersonName()?.let { add("Substitute: $it") }
                                }.joinToString("\n"))
                            },
                            overlineContent = {
                                Text(
                                    review?.displayStatus() ?: "Needs review",
                                    color = if (review == null) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            },
                            trailingContent = { Icon(MaterialSymbol("chevron-right"), null) },
                            modifier = Modifier.clickable(role = Role.Button) { selected = meeting to slot },
                            colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                        )
                    }
                }
            }
        }
    }
    selected?.let { (meeting, slot) ->
        val person = store.data.value?.people?.firstOrNull { it.id == slot.personId }
        LaunchedEffect(person?.id, person?.avatarUpdatedAt) { if (person != null) store.loadPersonPhoto(person) }
        val existingReview = statusBySlot["${meeting.date}|${meeting.type}|${slot.department}|${slot.key.removePrefix("dept:")}"]
        SchedulerDialog(onDismissRequest = { selected = null }) {
            Surface(
                modifier = Modifier.fillMaxWidth().heightIn(max = 560.dp),
                shape = MaterialTheme.shapes.extraLarge,
                color = MaterialTheme.colorScheme.surfaceContainerHigh
            ) {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    Text(
                        "Review task",
                        style = MaterialTheme.typography.headlineSmall,
                        modifier = Modifier.padding(SchedulerSpacing.xxLarge)
                    )
                    ListItem(
                        headlineContent = { Text(slot.name ?: "Personnel") },
                        supportingContent = { Text("${meetingTitle(meeting)} · ${friendlyDate(meeting.date)} · ${prettyTime(meeting.time)}") },
                        overlineContent = { Text(slot.label) },
                        leadingContent = { Avatar(slot.name ?: "?", SchedulerSpacing.avatarSize, person?.let { store.personPhotos.value[it.id] }) },
                        colors = ListItemDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainer)
                    )
                    Text(
                        "Task status",
                        style = MaterialTheme.typography.titleSmall,
                        modifier = Modifier.padding(horizontal = SchedulerSpacing.xxLarge, vertical = SchedulerSpacing.medium)
                    )
                    val options = listOf(
                        "completed" to "Completed",
                        "not_completed" to "Not completed",
                        "excused" to "Excused",
                        "cancelled" to "Cancelled"
                    )
                    Column(Modifier.selectableGroup()) {
                        options.forEach { (status, title) ->
                            SchedulerChoiceRow(title, selected = existingReview?.displayStatus() == title) {
                                if (status == "excused" || status == "cancelled") {
                                    selectedSubstituteId = existingReview?.substitutePersonId()
                                    pendingOriginalStatus = existingReview?.initialPersonStatus()
                                    substituteChoice = Triple(meeting, slot, status)
                                    selected = null
                                } else {
                                    val substitute = existingReview?.substitutePersonId()?.let { id ->
                                        store.data.value?.people?.firstOrNull { it.id == id }
                                    }
                                    selected = null
                                    scope.launch {
                                        onReview(meeting, slot, status, substitute, existingReview?.initialPersonStatus())
                                        refresh++
                                    }
                                }
                            }
                        }
                    }
                    SchedulerDialogActions(Modifier.padding(horizontal = SchedulerSpacing.large, vertical = SchedulerSpacing.small)) {
                        TextButton(onClick = { selected = null }) { Text("Cancel") }
                    }
                }
            }
        }
    }
    substituteChoice?.let { (meeting, slot, status) ->
        // Substitute selection uses the full personnel directory, regardless of department eligibility or other assignments that day.
        val people = store.data.value?.people.orEmpty()
        val candidates = remember(people, slot.personId) { people.filter { it.id != slot.personId } }
        SchedulerDialog(onDismissRequest = { substituteChoice = null }) {
            Surface(
                modifier = Modifier.fillMaxWidth().heightIn(max = 560.dp),
                shape = MaterialTheme.shapes.extraLarge,
                color = MaterialTheme.colorScheme.surfaceContainerHigh
            ) {
                Column {
                    LazyColumn(Modifier.weight(1f, fill = false).selectableGroup()) {
                        item {
                            Column(
                                Modifier.padding(SchedulerSpacing.xxLarge),
                                verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
                            ) {
                                Text(if (status == "cancelled") "Who substituted?" else "Who covered this task?", style = MaterialTheme.typography.headlineSmall)
                                Text(
                                    "${slot.name ?: "Assigned person"} · ${slot.label} · ${friendlyDate(meeting.date)}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            SchedulerChoiceRow("No substitute", selectedSubstituteId == null) { selectedSubstituteId = null }
                        }
                        items(candidates, key = { it.id }) { candidate ->
                            LaunchedEffect(candidate.id, candidate.avatarUpdatedAt) { store.loadPersonPhoto(candidate) }
                            SchedulerChoiceRow(
                                label = candidate.name,
                                selected = selectedSubstituteId == candidate.id,
                                supportingContent = { Text("Group ${candidate.group}") },
                                leadingContent = { Avatar(candidate.name, SchedulerSpacing.avatarSize, store.personPhotos.value[candidate.id]) },
                                onClick = { selectedSubstituteId = candidate.id }
                            )
                        }
                    }
                    SchedulerDialogActions(Modifier.padding(horizontal = SchedulerSpacing.large, vertical = SchedulerSpacing.small)) {
                        TextButton(onClick = { substituteChoice = null }) { Text("Cancel") }
                        Button(onClick = {
                            val substitute = candidates.firstOrNull { it.id == selectedSubstituteId }
                            substituteChoice = null
                            scope.launch { onReview(meeting, slot, status, substitute, pendingOriginalStatus); refresh++ }
                        }) { Text("Save") }
                    }
                }
            }
        }
    }
}

private data class PerformanceRow(val person: Person, val completed: List<TaskReview>, val missed: List<TaskReview>, val percent: Int)

@Composable
private fun TopPerformersScreen(store: AppStore) {
    var reviews by remember { mutableStateOf(store.allTaskReviews.value.orEmpty()) }
    var people by remember { mutableStateOf(store.data.value?.people.orEmpty()) }
    var loading by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var refresh by remember { mutableIntStateOf(0) }
    var expandedPeople by remember { mutableStateOf<Set<String>>(emptySet()) }
    val detailsStart = LocalDate.now().minusDays(20)
    val allowedDepartments = remember(store.user.value?.permissions) {
        val user = store.user.value
        if (user?.role != "assistant") setOf("mic", "av", "attendant") else runCatching {
            val rows = JSONObject(user.permissions).optJSONArray("departments")
            if (rows == null) setOf("mic", "av", "attendant") else (0 until rows.length()).map { rows.optString(it) }.toSet()
        }.getOrDefault(emptySet())
    }
    LaunchedEffect(refresh) {
        loading = true
        loadError = null
        try {
            coroutineScope {
                val history = async { store.loadAllTaskReviews(forceRefresh = refresh > 0) }
                val personMap = store.data.value?.people.orEmpty().associateBy { it.id }.toMutableMap()
                if (store.dataMonth.value != YearMonth.now()) {
                    store.loadMonthForExport(YearMonth.now()).people.forEach { personMap[it.id] = it }
                }
                people = personMap.values.toList()
                reviews = history.await()
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (failure: Exception) {
            loadError = failure.message ?: "Could not load performance history."
        } finally {
            loading = false
        }
    }
    var grouped by remember { mutableStateOf<List<PerformanceRow>?>(null) }
    LaunchedEffect(reviews, people, allowedDepartments) {
        val result = withContext(Dispatchers.Default) {
            val byPerson = reviews.asSequence().filter { it.department in allowedDepartments && it.status != "excused" }
                .groupBy { it.performancePersonId() }
            people.mapNotNull { person ->
                val rows = byPerson[person.id].orEmpty()
                if (rows.isEmpty()) return@mapNotNull null
                val completed = rows.filter { it.status == "completed" }
                val missed = rows.filter { it.status == "not_completed" }
                PerformanceRow(person, completed, missed, completed.size * 100 / rows.size)
            }.sortedWith(compareByDescending<PerformanceRow> { it.completed.size }.thenBy { it.person.name.lowercase() })
        }
        grouped = result
    }
    val rankings = grouped.orEmpty()

    Column(Modifier.fillMaxSize()) {
        Column(
            Modifier.fillMaxWidth().padding(SchedulerSpacing.large),
            verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
        ) {
            Text(
                "Ranked by completed assignments. Excused tasks are excluded.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            if (store.user.value?.role == "admin") {
                TextButton(onClick = { store.page.value = "Task Review" }, modifier = Modifier.align(Alignment.End)) {
                    Text("Task Review")
                }
            }
        }
        if (loadError == null && (grouped == null || (loading && rankings.isEmpty()))) Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) { LoadingStatePanel("Loading performance", "Calculating completed assignments.") }
        else if (loadError != null) Box(Modifier.weight(1f).fillMaxWidth().padding(SchedulerSpacing.xLarge), contentAlignment = Alignment.Center) { StatePanel("cloud-off", "Performance isn’t available", loadError!!, isError = true, actionLabel = "Try again", onAction = { refresh++ }) }
        else if (rankings.isEmpty()) Box(Modifier.weight(1f).fillMaxWidth().padding(SchedulerSpacing.xLarge), contentAlignment = Alignment.Center) { StatePanel("trophy", "No reviewed tasks yet", "Performance rankings will appear after tasks have been reviewed.") }
        else LazyColumn(contentPadding = PaddingValues(horizontal = SchedulerSpacing.large, vertical = SchedulerSpacing.small), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)) {
            itemsIndexed(rankings, key = { _, row -> row.person.id }) { index, indexed ->
                val person = indexed.person
                val completedTasks = indexed.completed
                val missedTasks = indexed.missed
                val percent = indexed.percent
                val rank = index + 1
                val needsSupport = rank > 3 && missedTasks.size > completedTasks.size
                LaunchedEffect(person.id, person.avatarUpdatedAt) { store.loadPersonPhoto(person) }
                val expanded = person.id in expandedPeople
                OutlinedCard(Modifier.fillMaxWidth()) {
                    val rankLabel = when (rank) {
                        1 -> "1st place"
                        2 -> "2nd place"
                        3 -> "3rd place"
                        else -> "Rank $rank"
                    }
                    ListItem(
                        headlineContent = { Text(person.name) },
                        supportingContent = {
                            Text(buildList {
                                add("Group ${person.group} · ${completedTasks.size} completed · $percent%")
                                if (needsSupport) add("Needs support")
                            }.joinToString("\n"))
                        },
                        overlineContent = { Text(rankLabel, color = MaterialTheme.colorScheme.primary) },
                        leadingContent = { Avatar(person.name, SchedulerSpacing.avatarSize, store.personPhotos.value[person.id]) },
                        trailingContent = { Icon(MaterialSymbol(if (expanded) "chevron-up" else "chevron-down"), null) },
                        modifier = Modifier.clickable(role = Role.Button) {
                            expandedPeople = if (expanded) expandedPeople - person.id else expandedPeople + person.id
                        }.semantics { stateDescription = if (expanded) "Expanded" else "Collapsed" },
                        colors = ListItemDefaults.colors(
                            containerColor = if (expanded) MaterialTheme.colorScheme.surfaceContainerHigh else MaterialTheme.colorScheme.surfaceContainerLow
                        )
                    )
                    if (expanded) {
                        HorizontalDivider()
                        Text(
                            "Tasks from the last 3 weeks",
                            style = MaterialTheme.typography.titleSmall,
                            modifier = Modifier.padding(SchedulerSpacing.large)
                        )
                        val detailRows = remember(completedTasks, missedTasks, detailsStart) {
                            (completedTasks + missedTasks)
                                .filter { runCatching { LocalDate.parse(it.date) >= detailsStart }.getOrDefault(false) }
                                .sortedByDescending { it.date }
                        }
                        if (detailRows.isEmpty()) {
                            Text(
                                "No tasks in the last 3 weeks.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(start = SchedulerSpacing.large, end = SchedulerSpacing.large, bottom = SchedulerSpacing.large)
                            )
                        }
                        detailRows.forEach { task ->
                            ListItem(
                                headlineContent = { Text(taskSlotLabel(task.slotKey)) },
                                supportingContent = { Text("${deptLabel(task.department)} · ${meetingLabel(task.type)}, ${friendlyDate(task.date)}") },
                                overlineContent = { Text(if (task.status == "completed") "Completed" else "Not completed") },
                                colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                            )
                        }
                    }
                }
            }
        }
    }
}

private fun TaskReview.performancePersonId(): String =
    if (status == "completed") creditedPersonId() else personId

private fun taskSlotLabel(key: String): String = when (key.removePrefix("dept:")) {
    "main_mic_1" -> "Main Mic 1"; "main_mic_2" -> "Main Mic 2"; "backup_mic_1" -> "Backup Mic 1"; "backup_mic_2" -> "Backup Mic 2"
    "audio_operator" -> "Audio Operator"; "video_operator" -> "Video Operator"; "backup_av_operator" -> "Backup A/V Operator"; "attendant_1" -> "Platform"; "backup_attendant" -> "Platform Backup"
    else -> key.removePrefix("dept:").replace('_', ' ').replaceFirstChar(Char::uppercase)
}

@Composable
private fun ReportsScreen(data: ScheduleData?, localConfig: LocalWorkspaceConfig? = null) {
    val meetings = data?.meetings.orEmpty()
    val slots = remember(data) { meetings.flatMap { it.slots } }
    val coverageByDepartment = remember(slots) { slots.groupBy { it.department } }
    val filled = remember(slots) { slots.count { it.name != null } }
    val departmentCoverage = if (localConfig != null) {
        localConfig.departments.filter { it.active }.map { it.id to it.label }
    } else {
        slots.map { it.department }.distinct().map { id ->
            id to when (id) { "mic" -> "Mic Men"; "av" -> "Audio / Video"; "attendant", "platform" -> "Platform"; else -> id.removePrefix("dept:").replace('_', ' ').replaceFirstChar(Char::uppercase) }
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp)) {
        val coverage = if (slots.isEmpty()) 0f else filled.toFloat() / slots.size
        Card(
            Modifier.fillMaxWidth(),
            shape = MaterialTheme.shapes.medium,
            colors = CardDefaults.cardColors(
                containerColor = MaterialTheme.colorScheme.primaryContainer,
                contentColor = MaterialTheme.colorScheme.onPrimaryContainer
            )
        ) {
            Column(Modifier.padding(SchedulerSpacing.xLarge), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                Text("Schedule coverage", style = MaterialTheme.typography.titleLarge)
                Text(if (slots.isEmpty()) "—" else "${filled * 100 / slots.size}%", style = MaterialTheme.typography.headlineLarge)
                Text("Current month", style = MaterialTheme.typography.bodyMedium)
                LinearProgressIndicator(
                    progress = { coverage },
                    modifier = Modifier.fillMaxWidth().height(8.dp).clip(CircleShape),
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    trackColor = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = .18f)
                )
            }
        }
        Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) { MetricCard("${meetings.size}", "Meetings", Modifier.weight(1f)); MetricCard("$filled", "Filled", Modifier.weight(1f)); MetricCard("${(slots.size-filled).coerceAtLeast(0)}", "Vacant", Modifier.weight(1f)) }
        if (departmentCoverage.isNotEmpty()) {
            Text("Department Coverage", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 22.dp, bottom = 8.dp))
            departmentCoverage.forEach { (id,label) ->
                val group = coverageByDepartment[id].orEmpty()
                val filledInDepartment = group.count { it.name != null }
                RowCard(title = label, subtitle = "$filledInDepartment of ${group.size} positions filled", trailing = "${group.size - filledInDepartment} vacant")
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun ExportScreen(store: AppStore) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var month by remember { mutableStateOf(store.month.value) }
    var selectedWeek by remember(month) { mutableStateOf(exportWeeks(month).firstOrNull { LocalDate.now() in it.first..it.second }?.first ?: firstExportWeek(month)) }
    var exportData by remember(month) { mutableStateOf(store.data.value.takeIf { store.dataMonth.value == month }) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var weekPickerOpen by remember { mutableStateOf(false) }
    var monthPickerOpen by remember { mutableStateOf(false) }
    val weeks = remember(month) { exportWeeks(month) }
    LaunchedEffect(month) {
        loadError = null
        try { exportData = store.loadMonthForExport(month) }
        catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled }
        catch (failure: Exception) { loadError = failure.message ?: "Could not load this month." }
    }
    val chosenWeek = weeks.firstOrNull { it.first == selectedWeek } ?: weeks.first()
    val selectedMeetings = exportData?.meetings.orEmpty().filter { meeting ->
        val date = runCatching { LocalDate.parse(meeting.date) }.getOrNull()
        date != null && date in chosenWeek.first..chosenWeek.second && YearMonth.from(date) == month
    }.sortedBy { it.date }
    val period = "${chosenWeek.first.format(DateTimeFormatter.ofPattern("MMM d, yyyy"))} – ${chosenWeek.second.format(DateTimeFormatter.ofPattern("MMM d, yyyy"))}"
    val posterDepartments = store.workspaceConfig?.departments?.filter { department ->
        department.active || selectedMeetings.any { meeting -> meeting.slots.any { it.department == department.id } }
    }?.map { it.id to it.label }.orEmpty()
    val congregation = exportData?.settings?.name ?: "Congregation"
    val poster by key(exportData != null, congregation, selectedMeetings, period, posterDepartments) {
        produceState<Bitmap?>(null) {
            if (exportData == null) return@produceState
            try {
                value = store.schedulePoster(congregation, selectedMeetings, period, posterDepartments)
            } catch (cancelled: kotlinx.coroutines.CancellationException) { throw cancelled }
            catch (e: Exception) { loadError = e.message ?: "Could not render schedule image." }
        }
    }
    Column(Modifier.fillMaxSize()) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            val selectedWeekNumber = (weeks.indexOfFirst { it.first == selectedWeek } + 1).coerceAtLeast(1)
            SchedulerPairedControls(firstWeight = .9f, secondWeight = 1.25f, first = { modifier ->
                ExportPickerField(
                    modifier = modifier,
                    label = "Month",
                    value = month.format(DateTimeFormatter.ofPattern("MMM yyyy")),
                    onClick = { monthPickerOpen = true }
                )
            }, second = { modifier ->
                ExportPickerField(
                    modifier = modifier,
                    label = "Week $selectedWeekNumber",
                    value = "${chosenWeek.first.format(DateTimeFormatter.ofPattern("MMM d"))} – ${chosenWeek.second.format(DateTimeFormatter.ofPattern("MMM d"))}",
                    onClick = { weekPickerOpen = true }
                )
            })
            val error = loadError
            if (error != null) {
                StatePanel("error", "Schedule preview unavailable", error, isError = true)
            } else {
                SchedulePosterPreview(poster, Modifier.fillMaxWidth())
            }
        }
        Surface(tonalElevation = 2.dp, color = MaterialTheme.colorScheme.background) {
            Button(onClick = {
                val image = poster
                if (image != null) scope.launch {
                    try {
                        val uri = withContext(Dispatchers.IO) { createPosterShareUri(context, image, selectedWeek) }
                        val send = Intent(Intent.ACTION_SEND).apply {
                            type = "image/png"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            clipData = ClipData.newUri(context.contentResolver, "Schedule image", uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        context.startActivity(Intent.createChooser(send, "Share schedule"))
                    } catch (e: Exception) {
                        android.widget.Toast.makeText(context, e.message ?: "Could not prepare schedule image.", android.widget.Toast.LENGTH_LONG).show()
                    }
                }
            }, enabled = poster != null && selectedMeetings.isNotEmpty() && loadError == null, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp).heightIn(min = 54.dp), shape = CircleShape) {
                Icon(MaterialSymbol("share-2"), null, Modifier.size(20.dp))
                Spacer(Modifier.width(SchedulerSpacing.small))
                Text("Share schedule")
            }
        }
    }
    if (monthPickerOpen) ExportMonthPickerDialog(month, onDismiss = { monthPickerOpen = false }, onSelect = { month = it; monthPickerOpen = false })
    if (weekPickerOpen) WeekPickerDialog(month, weeks, selectedWeek, onDismiss = { weekPickerOpen = false }, onSelect = { selectedWeek = it; weekPickerOpen = false })
}

@Composable
private fun ExportPickerField(modifier: Modifier = Modifier, label: String, value: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 54.dp),
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Row(Modifier.fillMaxWidth().heightIn(min = 54.dp).padding(horizontal = 11.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.Center) {
                Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Medium, maxLines = 1)
                Text(value, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.width(4.dp))
            Icon(MaterialSymbol("chevron-down"), "Choose $label", tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(16.dp))
        }
    }
}

@Composable
private fun ExportMonthPickerDialog(month: YearMonth, onDismiss: () -> Unit, onSelect: (YearMonth) -> Unit) {
    var year by remember(month) { mutableIntStateOf(month.year) }
    val months = (1..12).map { YearMonth.of(year, it) }
    SchedulerDialog(onDismissRequest = onDismiss) {
        Card(shape = MaterialTheme.shapes.extraLarge, colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
            Column(Modifier.padding(18.dp)) {
                Text("Choose month", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                Row(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    IconButton(onClick = { year-- }, modifier = Modifier.size(48.dp)) { Icon(MaterialSymbol("chevron-left"), "Previous year", tint = MaterialTheme.colorScheme.primary) }
                    Text(year.toString(), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                    IconButton(onClick = { year++ }, modifier = Modifier.size(48.dp)) { Icon(MaterialSymbol("chevron-right"), "Next year", tint = MaterialTheme.colorScheme.primary) }
                }
                months.chunked(3).forEach { rowMonths ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        rowMonths.forEach { option ->
                            val selected = option == month
                            Surface(onClick = { onSelect(option) }, modifier = Modifier.weight(1f).padding(bottom = SchedulerSpacing.small).heightIn(min = SchedulerSpacing.controlHeight), shape = MaterialTheme.shapes.small, color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant, border = androidx.compose.foundation.BorderStroke(1.dp, if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant)) {
                                Box(contentAlignment = Alignment.Center) { Text(option.format(DateTimeFormatter.ofPattern("MMM")), style = MaterialTheme.typography.bodySmall, fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium, color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface) }
                            }
                        }
                    }
                }
                TextButton(onClick = onDismiss, modifier = Modifier.align(Alignment.End)) { Text("Cancel") }
            }
        }
    }
}

@Composable
private fun WeekPickerDialog(month: YearMonth, weeks: List<Pair<LocalDate, LocalDate>>, selected: LocalDate, onDismiss: () -> Unit, onSelect: (LocalDate) -> Unit) {
    SchedulerDialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Card(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.extraLarge, colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
            Column(Modifier.padding(16.dp)) {
                Text("Choose a week", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                Text(month.format(DateTimeFormatter.ofPattern("MMMM yyyy")), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 3.dp, bottom = 12.dp))
                weeks.forEachIndexed { index, range ->
                    val active = range.first == selected
                    Surface(onClick = { onSelect(range.first) }, modifier = Modifier.fillMaxWidth().padding(bottom = 7.dp), shape = MaterialTheme.shapes.small, color = if (active) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surfaceVariant, border = androidx.compose.foundation.BorderStroke(1.dp, if (active) MaterialTheme.colorScheme.primary.copy(alpha = .4f) else MaterialTheme.colorScheme.outlineVariant)) {
                        Row(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Week ${index + 1}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                                Text("${range.first.format(DateTimeFormatter.ofPattern("MMM d"))} – ${range.second.format(DateTimeFormatter.ofPattern("MMM d, yyyy"))}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            if (active) Icon(MaterialSymbol("check"), "Selected week", tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                        }
                    }
                }
                TextButton(onClick = onDismiss, modifier = Modifier.align(Alignment.End)) { Text("Cancel") }
            }
        }
    }
}

private fun exportWeeks(month: YearMonth): List<Pair<LocalDate, LocalDate>> {
    var monday = firstExportWeek(month)
    val weeks = mutableListOf<Pair<LocalDate, LocalDate>>()
    while (monday <= month.atEndOfMonth()) { weeks += monday to monday.plusDays(6); monday = monday.plusDays(7) }
    return weeks
}

private fun firstExportWeek(month: YearMonth): LocalDate {
    val first = month.atDay(1)
    return first.minusDays((first.dayOfWeek.value - 1).toLong())
}

private fun renderSchedulePoster(
    context: android.content.Context,
    congregation: String,
    meetings: List<Meeting>,
    period: String,
    departments: List<Pair<String, String>>
): Bitmap {
    val width = 1080
    val margin = 62f
    val headerHeight = 209f
    val meetingTop = 22f
    val cardHeader = 74f
    val slotHeight = 80f
    // Extra bottom breathing room keeps the last personnel name away from the card rule.
    val columns = departments.ifEmpty { listOf("none" to "No departments configured") }
    val layouts = meetings.map { meeting -> posterSectionRows(columns.map { it.first }, meeting.slots.groupingBy { it.department }.eachCount()) }
    val cardHeights = layouts.map { rows -> cardHeader + rows.sumOf { it.height.toDouble() }.toFloat() }
    val footerHeight = 72f
    val height = (headerHeight + cardHeights.sum() + meetings.size * meetingTop + footerHeight + 24).toInt().coerceAtLeast(800)
    require(height <= 16384 && width.toLong() * height * 4 <= Runtime.getRuntime().maxMemory() / 4) {
        "This weekly card is too large. Reduce the active departments or roles before exporting."
    }
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    // The exported image has a fixed print palette, independent of app appearance.
    val paper = android.graphics.Color.rgb(244, 240, 224)
    val ink = android.graphics.Color.rgb(39, 38, 32)
    val muted = android.graphics.Color.rgb(105, 100, 85)
    val border = android.graphics.Color.rgb(207, 199, 174)
    val accent = android.graphics.Color.rgb(43, 108, 99)
    val bandColors = mapOf(
        java.time.DayOfWeek.MONDAY to android.graphics.Color.rgb(57, 104, 137),
        java.time.DayOfWeek.TUESDAY to android.graphics.Color.rgb(163, 83, 61),
        java.time.DayOfWeek.WEDNESDAY to android.graphics.Color.rgb(46, 113, 102),
        java.time.DayOfWeek.THURSDAY to android.graphics.Color.rgb(75, 103, 78),
        java.time.DayOfWeek.FRIDAY to android.graphics.Color.rgb(111, 101, 49),
        java.time.DayOfWeek.SATURDAY to android.graphics.Color.rgb(157, 112, 56),
        java.time.DayOfWeek.SUNDAY to android.graphics.Color.rgb(156, 126, 52)
    )
    canvas.drawColor(paper)
    fun p(color: Int, size: Float, bold: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color; textSize = size; typeface = ResourcesCompat.getFont(context, if (bold) R.font.google_sans_bold else R.font.google_sans_regular) }
    val title = p(ink, 43f, true)
    val header = p(android.graphics.Color.WHITE, 22f, true)
    val date = p(android.graphics.Color.WHITE, 18f)
    val deptTitle = p(accent, 19f, true)
    val rolePaint = p(muted, 14f, true)
    val namePaint = p(ink, 19f, true)
    val emptyPaint = p(muted, 19f)
    canvas.drawText("CONGREGATION ASSIGNMENT SCHEDULE", margin, 80f, title)
    val pill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = accent }
    canvas.drawRoundRect(android.graphics.RectF(margin, 112f, margin + 365f, 160f), 24f, 24f, pill)
    canvas.drawText(period.uppercase(), margin + 20f, 143f, p(android.graphics.Color.WHITE, 17f, true))
    canvas.drawLine(margin, 190f, width - margin, 190f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink; strokeWidth = 5f })
    var y = headerHeight
    meetings.forEachIndexed { meetingIndex, meeting ->
        val cardHeight = cardHeights[meetingIndex]
        val cardRect = android.graphics.RectF(margin, y, width - margin, y + cardHeight)
        canvas.drawRect(cardRect, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = paper })
        canvas.drawRect(cardRect, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = border; style = Paint.Style.STROKE; strokeWidth = 4f })
        val meetingDay = runCatching { LocalDate.parse(meeting.date).dayOfWeek }.getOrNull()
        val band = bandColors[meetingDay] ?: accent
        canvas.drawRect(margin + 3f, y + 3f, width - margin - 3f, y + cardHeader, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = band })
        canvas.drawText("${meetingTitle(meeting).uppercase()} MEETING", margin + 22f, y + 47f, header)
        val meetingDate = runCatching { LocalDate.parse(meeting.date).format(DateTimeFormatter.ofPattern("MMM d, yyyy")) }.getOrDefault(meeting.date)
        val meta = "$meetingDate · ${prettyTime(meeting.time)}"
        val metaWidth = date.measureText(meta)
        canvas.drawText(meta, width - margin - 22f - metaWidth, y + 46f, date)
        val innerLeft = margin + 24f
        val innerRight = width - margin - 24f
        var sectionTop = y + cardHeader
        layouts[meetingIndex].forEach { section ->
            val colWidth = (innerRight - innerLeft) / section.departments.size
            section.departments.forEachIndexed { index, deptId ->
                val left = innerLeft + index * colWidth
                if (index > 0) canvas.drawLine(left - 16f, sectionTop + 24f, left - 16f, sectionTop + section.height - 24f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = border; strokeWidth = 3f })
                val label = columns.first { it.first == deptId }.second.uppercase().take(22)
                canvas.drawText(label, left, sectionTop + 42f, deptTitle)
                meeting.slots.filter { it.department == deptId }.forEachIndexed { slotIndex, slot ->
                    val slotY = sectionTop + 80f + slotIndex * slotHeight
                    canvas.drawText(slot.label.uppercase().take(28), left, slotY, rolePaint)
                    val person = slot.name?.takeIf { it.isNotBlank() } ?: "—"
                    canvas.drawText(person, left, slotY + 27f, if (person == "—") emptyPaint else namePaint)
                }
            }
            sectionTop += section.height
        }
        y += cardHeight + meetingTop
    }
    val footerY = height - footerHeight
    canvas.drawLine(margin, footerY, width - margin, footerY, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ink; strokeWidth = 4f })
    val footerName = congregation.uppercase()
    val footerPaint = p(muted, 22f, true).apply { letterSpacing = .12f }
    val nameWidth = footerPaint.measureText(footerName)
    val availableWidth = width - 2 * margin
    if (nameWidth > availableWidth) footerPaint.textScaleX = availableWidth / nameWidth
    canvas.drawText(footerName, margin, footerY + 43f, footerPaint)
    return bitmap
}

private fun createPosterShareUri(context: android.content.Context, poster: Bitmap, week: LocalDate): Uri {
    val folder = File(context.cacheDir, "shared-schedules").apply { mkdirs() }
    val file = File(folder, "Congregation-Schedule-${week}.png")
    file.outputStream().use { output -> if (!poster.compress(Bitmap.CompressFormat.PNG, 100, output)) error("Could not create PNG image.") }
    return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
}

@Composable
private fun SettingsScreen(store: AppStore, scope: kotlinx.coroutines.CoroutineScope, snackbar: SnackbarHostState, appLock: AppLockController, onDelete: (ManagedUser) -> Unit, onAddAccount: () -> Unit, onBackup: () -> Unit, onRestore: () -> Unit, onChooseAutoBackupFolder: () -> Unit, onAutoBackupToggle: (Boolean) -> Unit) {
    var expanded by remember { mutableStateOf<String?>(null) }
    var name by remember(store.data.value?.settings?.name) { mutableStateOf(store.data.value?.settings?.name ?: "") }
    var thu by remember(store.data.value?.settings?.thursday) { mutableStateOf(store.data.value?.settings?.thursday ?: "18:00") }
    var sat by remember(store.data.value?.settings?.saturday) { mutableStateOf(store.data.value?.settings?.saturday ?: "15:30") }
    var sun by remember(store.data.value?.settings?.sunday) { mutableStateOf(store.data.value?.settings?.sunday ?: "07:45") }
    val admin = store.user.value?.role == "admin"
    var localConfigDialog by remember { mutableStateOf(false) }
    val canManageWorkspace = store.user.value?.role != "viewer"
    val workspaceName = store.data.value?.settings?.name ?: "Congregation"
    val workspaceMode = when {
        store.localMode -> "Local"
        store.online.value -> "Shared"
        else -> "Shared · Offline"
    }
    val workspaceSummary = "$workspaceName · $workspaceMode"
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(SchedulerSpacing.large)) {
        if (canManageWorkspace || (!store.localMode && !store.online.value)) {
            SettingSection("Workspace", workspaceSummary, "building-2", expanded == "workspace", {
                expanded = if (expanded == "workspace") null else "workspace"
            }) {
                if (canManageWorkspace) {
                    OutlinedTextField(
                        name, { name = it }, label = { Text("Congregation name") },
                        modifier = Modifier.fillMaxWidth(), singleLine = true
                    )
                    Button(
                        enabled = name.isNotBlank() && name != store.data.value?.settings?.name,
                        onClick = {
                            scope.launch {
                                try {
                                    store.saveWorkspace(WorkspaceSettings(name.trim(), thu, sat, sun))
                                    snackbar.showSnackbar("Congregation name saved.")
                                } catch (cancelled: kotlinx.coroutines.CancellationException) {
                                    throw cancelled
                                } catch (failure: Exception) {
                                    snackbar.showSnackbar(failure.message ?: "Could not save the congregation name.")
                                }
                            }
                        },
                        modifier = Modifier.align(Alignment.End).padding(top = SchedulerSpacing.small)
                    ) { Text("Save name") }
                    if (admin) {
                        HorizontalDivider(Modifier.padding(vertical = SchedulerSpacing.small))
                        ListItem(
                            headlineContent = { Text("Groups, departments & meetings") },
                            trailingContent = { Icon(MaterialSymbol("chevron-right"), null) },
                            modifier = Modifier.clickable { localConfigDialog = true },
                            colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                        )
                    }
                }
                if (!store.localMode && !store.online.value) {
                    Text(
                        "Offline · Last sync: ${syncTimeLabel(store.lastSyncedAt.value) ?: "Not recorded"}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        } else {
            RowCard(icon = "building-2", title = "Workspace", subtitle = workspaceSummary)
        }
        SettingSection("Appearance", "Theme, palette and text size", "palette", expanded == "appearance", {
            expanded = if (expanded == "appearance") null else "appearance"
        }) {
            Text("Theme", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 6.dp, bottom = 4.dp))
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("system" to "Follow system", "light" to "Light", "dark" to "Dark").forEach { (mode, label) ->
                    FilterChip(
                        selected = store.themeMode.value == mode,
                        onClick = { store.setThemeMode(mode) },
                        label = { Text(label, maxLines = 1, style = MaterialTheme.typography.bodySmall) }
                    )
                }
            }
            HorizontalDivider(Modifier.padding(vertical = 10.dp), color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = .65f))
            Text("Color palette", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
            androidx.compose.foundation.layout.FlowRow(
                modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                SchedulerPaletteOptions.forEach { option ->
                    FilterChip(
                        selected = store.colorPalette.value == option.id,
                        onClick = { store.setColorPalette(option.id) },
                        label = { Text(option.label, maxLines = 1, style = MaterialTheme.typography.bodySmall) },
                        leadingIcon = {
                            Box(Modifier.size(13.dp).clip(CircleShape).background(option.swatch))
                        }
                    )
                }
            }
            HorizontalDivider(Modifier.padding(vertical = 10.dp), color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = .65f))
            Text("App text size · ${(store.fontScale.value * 100).roundToInt()}%", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = { store.setFontScale(store.fontScale.value - .05f) }, enabled = store.fontScale.value > .85f) { Text("A−", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary) }
                Slider(value = store.fontScale.value, onValueChange = store::setFontScale, valueRange = .85f..1.30f, steps = 8, modifier = Modifier.weight(1f))
                IconButton(onClick = { store.setFontScale(store.fontScale.value + .05f) }, enabled = store.fontScale.value < 1.30f) { Text("A+", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary) }
            }
        }
        SettingSection("Security", if (appLock.enabled) "App lock on" else "App lock off", "lock", expanded == "security", {
            expanded = if (expanded == "security") null else "security"
        }) {
            PreferenceRow(icon="fingerprint",title="Biometric app lock",subtitle=if(appLock.enabled) "On · Unlock when you reopen the app" else "Fingerprint / secure face or phone screen lock") {
                Switch(checked=appLock.enabled,onCheckedChange=appLock::changeEnabled,enabled=!appLock.busy,colors=appSwitchColors())
            }
        }
        if (!store.localMode) SettingSection("Notifications", "Task assignments and device settings", "notifications", expanded == "notifications", {
            expanded = if (expanded == "notifications") null else "notifications"
        }) {
            TaskNotificationSettings(store, scope, snackbar)
        }
        if (store.localMode && canManageWorkspace) SettingSection(
            "Backup", "Back up or restore this device", "database", expanded == "data",
            { expanded = if (expanded == "data") null else "data" }
        ) {
            SchedulerPairedControls(modifier = Modifier.padding(top = SchedulerSpacing.small), first = { modifier ->
                OutlinedButton(onClick = onBackup, modifier = modifier) { Text("Back up") }
            }, second = { modifier ->
                OutlinedButton(onClick = onRestore, modifier = modifier) { Text("Restore") }
            })
            val backup = store.autoBackup.value
            PreferenceRow(icon="download",title="Automatic backup",subtitle=when {
                backup.folderName != null -> backup.folderName
                else -> "Save a copy to a folder you choose"
            }) {
                Switch(checked=backup.enabled,onCheckedChange=onAutoBackupToggle,colors=appSwitchColors())
            }
            OutlinedButton(onClick=onChooseAutoBackupFolder,modifier=Modifier.fillMaxWidth()) {
                Icon(MaterialSymbol("file-down"),null,Modifier.size(17.dp)); Spacer(Modifier.width(7.dp))
                Text(if(backup.folderName==null) "Choose backup folder" else "Change backup folder")
            }
            backup.lastSaved?.let { Text("Last saved: $it",style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant,modifier=Modifier.padding(top=4.dp)) }
            backup.error?.let { Text("Backup issue: $it",style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.error,modifier=Modifier.padding(top=4.dp)) }
        }
        if (admin && !store.localMode) SettingSection("Accounts & Access", "Manage roles and permissions", "users-round", expanded=="accounts", { expanded=if(expanded=="accounts")null else "accounts" }) {
            var selectedAccount by remember { mutableStateOf<ManagedUser?>(null) }
            var passwordAccount by remember { mutableStateOf<ManagedUser?>(null) }
            var pageAccessAccount by remember { mutableStateOf<ManagedUser?>(null) }
            FilledTonalButton(onClick = onAddAccount, modifier = Modifier.align(Alignment.End)) {
                Icon(MaterialSymbol("user-plus"), null, Modifier.size(18.dp))
                Spacer(Modifier.width(SchedulerSpacing.small))
                Text("Add account")
            }
            if (store.users.value.isEmpty()) {
                if (store.accountsLoading.value) LinearProgressIndicator(Modifier.fillMaxWidth())
                else Text("No accounts found.", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
            LazyColumn(Modifier.fillMaxWidth().heightIn(max = 440.dp)) {
                items(store.users.value, key = { it.id }) { account ->
                    LaunchedEffect(account.id, account.avatarUpdatedAt, account.hasAvatar) {
                        try {
                            store.loadAccountPhoto(account)
                        } catch (cancelled: kotlinx.coroutines.CancellationException) {
                            throw cancelled
                        } catch (_: Exception) {
                            // The list displays initials if the account photo is unavailable.
                        }
                    }
                    val status = if (account.active) "" else " · Disabled"
                    ListItem(
                        headlineContent = { Text(account.displayName) },
                        supportingContent = { Text("@${account.username} · ${roleLabel(account.role)}$status") },
                        leadingContent = { Avatar(account.displayName, SchedulerSpacing.avatarSize, store.accountPhotos.value[account.id]) },
                        trailingContent = { Icon(MaterialSymbol("chevron-right"), null) },
                        modifier = Modifier.clickable { selectedAccount = account },
                        colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                    )
                }
            }
            selectedAccount?.let { account ->
                SchedulerDialog(onDismissRequest={selectedAccount=null}) {
                    Card(shape=MaterialTheme.shapes.extraLarge,colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)) {
                        Column(Modifier.fillMaxWidth().imePadding().verticalScroll(rememberScrollState()).padding(22.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
                            Row(verticalAlignment=Alignment.CenterVertically) {
                                Avatar(account.displayName, size = 64.dp, photo = store.accountPhotos.value[account.id])
                                Spacer(Modifier.width(14.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(account.displayName,fontWeight=FontWeight.Bold,style = MaterialTheme.typography.titleLarge)
                                    Text("@${account.username} · ${roleLabel(account.role)}",color=MaterialTheme.colorScheme.onSurfaceVariant,style = MaterialTheme.typography.bodySmall)
                                }
                            }
                            HorizontalDivider(color=MaterialTheme.colorScheme.outlineVariant)
                            if (account.role != "admin") {
                                Text("Change role",style = MaterialTheme.typography.bodySmall,fontWeight=FontWeight.SemiBold,color=MaterialTheme.colorScheme.onSurfaceVariant)
                                Row(horizontalArrangement=Arrangement.spacedBy(4.dp)) {
                                    listOf("assistant" to "Editor", "viewer" to "Viewer").forEach { (role,label) ->
                                        FilterChip(selected=account.role==role,onClick={
                                            if(account.role != role) scope.launch {
                                                try { store.setRole(account,role); selectedAccount=null; snackbar.showSnackbar("Role changed to $label.") }
                                                catch(e:Exception) { snackbar.showSnackbar(e.message ?: "Could not change role.") }
                                            }
                                        },label={Text(label,style = MaterialTheme.typography.bodySmall)})
                                    }
                                }
                                OutlinedButton(onClick={pageAccessAccount=account;selectedAccount=null},modifier=Modifier.fillMaxWidth()) {
                                    Icon(MaterialSymbol("tune"),null,Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Page access")
                                }
                                OutlinedButton(onClick={passwordAccount=account;selectedAccount=null},modifier=Modifier.fillMaxWidth()) {
                                    Icon(MaterialSymbol("lock"),null,Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Reset password")
                                }
                                OutlinedButton(onClick={scope.launch {
                                    try { store.setActive(account,!account.active); selectedAccount=null; snackbar.showSnackbar(if(account.active)"Account disabled." else "Account enabled.") }
                                    catch(e:Exception) { snackbar.showSnackbar(e.message ?: "Could not update account status.") }
                                }},modifier=Modifier.fillMaxWidth()) {
                                    Icon(MaterialSymbol("block"),null,Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text(if(account.active)"Disable account" else "Enable account")
                                }
                            }
                            PersonnelNotificationActions(store, account)
                            if (account.role != "admin") {
                                HorizontalDivider()
                                TextButton(
                                    onClick = { selectedAccount = null; onDelete(account) },
                                    colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)
                                ) { Text("Delete account") }
                            }
                            TextButton(onClick={selectedAccount=null},modifier=Modifier.align(Alignment.End)){Text("Close")}
                        }
                    }
                }
            }
            pageAccessAccount?.let { account ->
                AccountPageAccessDialog(account,onDismiss={pageAccessAccount=null},onSave={pages ->
                    store.savePageAccess(account,pages)
                    snackbar.showSnackbar("Page access saved.")
                })
            }
            passwordAccount?.let { account ->
                AccountPasswordResetDialog(account,onDismiss={passwordAccount=null},onReset={password,confirm ->
                    store.resetPassword(account,password,confirm)
                    snackbar.showSnackbar("Password reset. This account must sign in again.")
                })
            }
        }
        SettingSection("About", "Version ${BuildConfig.VERSION_NAME}", "info", expanded == "about", {
            expanded = if (expanded == "about") null else "about"
        }) {
            SchedulerAbout()
        }
    }
    if (localConfigDialog && admin) LocalWorkspaceConfigDialog(
        initial = store.workspaceConfig ?: LocalWorkspaceConfig(0, emptyList(), emptyList()),
        maxGroups = if (store.localMode) 30 else 9,
        onDismiss = { localConfigDialog=false },
        onSave = { value ->
            if (store.localMode) store.saveLocalConfig(value) else store.saveCloudConfig(value)
            scope.launch { snackbar.showSnackbar("Workspace setup saved.") }
            scope.launch {
                try {
                    store.load()
                } catch (cancelled: kotlinx.coroutines.CancellationException) {
                    throw cancelled
                } catch (failure: Exception) {
                    snackbar.showSnackbar(failure.message ?: "Setup saved. Could not refresh the schedule.")
                }
            }
        }
    )
}

@Composable
private fun SchedulerAbout() {
    val context = LocalContext.current
    var showChangelog by remember { mutableStateOf(false) }
    val repository = "https://github.com/charledave2/jw-task-scheduler-android"
    val rowColors = ListItemDefaults.colors(containerColor = Color.Transparent)
    ListItem(
        headlineContent = { Text("Developer") },
        supportingContent = { Text("Charle Dave") },
        colors = rowColors
    )
    HorizontalDivider()
    ListItem(
        headlineContent = { Text("Changelog") },
        trailingContent = { Icon(MaterialSymbol("chevron-right"), null) },
        modifier = Modifier.clickable { showChangelog = true },
        colors = rowColors
    )
    HorizontalDivider()
    ListItem(
        headlineContent = { Text("GitHub repository") },
        supportingContent = { Text("charledave2/jw-task-scheduler-android") },
        trailingContent = { Icon(MaterialSymbol("chevron-right"), null) },
        modifier = Modifier.clickable {
            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(repository))) }
        },
        colors = rowColors
    )
    if (showChangelog) {
        var changelog by remember { mutableStateOf<List<String>?>(null) }
        LaunchedEffect(context) {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    context.assets.open("CHANGELOG.md").bufferedReader().use { reader ->
                        reader.readLines().filter { it.isNotBlank() && !it.startsWith("# ") }
                    }
                }.getOrDefault(emptyList())
            }
            changelog = result
        }
        SchedulerDialog(onDismissRequest = { showChangelog = false }) {
            Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                Column(
                    Modifier.fillMaxWidth().heightIn(max = 620.dp).padding(SchedulerSpacing.xLarge),
                    verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)
                ) {
                    Text("Changelog", style = MaterialTheme.typography.headlineSmall)
                    LazyColumn(Modifier.weight(1f, fill = false), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                        val notes = changelog
                        if (notes == null) item { SchedulerProgressIndicator(label = "Loading changelog") }
                        else if (notes.isEmpty()) item { Text("Changelog unavailable.", style = MaterialTheme.typography.bodyMedium) }
                        items(notes.orEmpty()) { line ->
                            if (line.startsWith("## ")) {
                                Text(line.removePrefix("## "), style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = SchedulerSpacing.small))
                            } else {
                                Text(if (line.startsWith("- ")) "• ${line.removePrefix("- ")}" else line, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }
                    TextButton(
                        onClick = { showChangelog = false },
                        modifier = Modifier.align(Alignment.End)
                    ) { Text("Close") }
                }
            }
        }
    }
}

private enum class WorkspaceEditorSection(val label: String) {
    Groups("Groups"), Departments("Departments"), Meetings("Meetings")
}

@Composable
private fun LocalWorkspaceConfigDialog(
    initial: LocalWorkspaceConfig,
    maxGroups: Int,
    onDismiss: () -> Unit,
    onSave: suspend (LocalWorkspaceConfig) -> Unit
) {
    var groupCount by remember { mutableIntStateOf(initial.groupCount) }
    var departments by remember { mutableStateOf(initial.departments) }
    var meetings by remember { mutableStateOf(initial.meetings) }
    var section by remember { mutableStateOf(WorkspaceEditorSection.Groups) }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    var newDepartment by remember { mutableStateOf("") }
    var newMeeting by remember { mutableStateOf("") }
    var newMeetingDay by remember { mutableIntStateOf(0) }
    var newMeetingTime by remember { mutableStateOf("") }
    val groupsScroll = rememberLazyListState()
    val departmentsScroll = rememberLazyListState()
    val meetingsScroll = rememberLazyListState()
    val scope = rememberCoroutineScope()

    fun updateDepartment(value: LocalDepartment) {
        departments = departments.map { if (it.id == value.id) value else it }
    }
    fun updateMeeting(value: LocalMeetingRule) {
        meetings = meetings.map { if (it.id == value.id) value else it }
    }

    SchedulerDialog(onDismissRequest = { if (!saving) onDismiss() }) {
        Surface(
            Modifier.fillMaxWidth().heightIn(max = 720.dp),
            shape = MaterialTheme.shapes.extraLarge,
            color = MaterialTheme.colorScheme.surfaceContainerLow
        ) {
            Column {
                Text(
                    "Workspace setup",
                    style = MaterialTheme.typography.titleLarge,
                    modifier = Modifier.padding(horizontal = SchedulerSpacing.xLarge, vertical = SchedulerSpacing.large)
                )
                ScrollableTabRow(
                    selectedTabIndex = section.ordinal,
                    edgePadding = SchedulerSpacing.small,
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow
                ) {
                    WorkspaceEditorSection.entries.forEach { tab ->
                        Tab(selected = tab == section, enabled = !saving, onClick = { section = tab }, text = { Text(tab.label) })
                    }
                }
                val scroll = when (section) {
                    WorkspaceEditorSection.Groups -> groupsScroll
                    WorkspaceEditorSection.Departments -> departmentsScroll
                    WorkspaceEditorSection.Meetings -> meetingsScroll
                }
                LazyColumn(
                    Modifier.weight(1f, fill = false),
                    state = scroll,
                    contentPadding = PaddingValues(SchedulerSpacing.large),
                    verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)
                ) {
                    when (section) {
                        WorkspaceEditorSection.Groups -> {
                            item {
                                Column(verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)) {
                                    ListItem(
                                        headlineContent = { Text("Number of groups") },
                                        supportingContent = { Text("Used for personnel and meeting eligibility") },
                                        colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                                    )
                                    Row(
                                        Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium, Alignment.CenterHorizontally),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        OutlinedIconButton(
                                            enabled = !saving && groupCount > 0,
                                            onClick = { groupCount-- },
                                            modifier = Modifier.semantics { contentDescription = "Remove one group" }
                                        ) { Text("−", style = MaterialTheme.typography.titleLarge) }
                                        Text(groupCount.toString(), style = MaterialTheme.typography.headlineSmall)
                                        OutlinedIconButton(
                                            enabled = !saving && groupCount < maxGroups,
                                            onClick = { groupCount++ }
                                        ) { Icon(MaterialSymbol("add"), "Add one group") }
                                    }
                                    if (groupCount < initial.groupCount) Text(
                                        "Groups above $groupCount will be removed from meeting eligibility when you save.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                        WorkspaceEditorSection.Departments -> {
                            items(departments, key = { it.id }) { dept ->
                                OutlinedCard {
                                    Column(
                                        Modifier.fillMaxWidth().padding(SchedulerSpacing.large),
                                        verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
                                    ) {
                                        WorkspaceEntryField("Department", dept.label, dept.active, saving,
                                            onChange = { updateDepartment(dept.copy(label = it)) },
                                            onToggle = { updateDepartment(dept.copy(active = !dept.active)) },
                                            onRemove = { departments = departments.filterNot { it.id == dept.id } })
                                        dept.roles.forEach { role ->
                                            key(role.id) {
                                                WorkspaceEntryField("Assignment role", role.label, role.active, saving,
                                                    onChange = { text -> updateDepartment(dept.copy(roles = dept.roles.map { if (it.id == role.id) it.copy(label = text) else it })) },
                                                    onToggle = { updateDepartment(dept.copy(roles = dept.roles.map { if (it.id == role.id) it.copy(active = !it.active) else it })) },
                                                    onRemove = { updateDepartment(dept.copy(roles = dept.roles.filterNot { it.id == role.id })) })
                                            }
                                        }
                                        TextButton(enabled = !saving, onClick = {
                                            updateDepartment(dept.copy(roles = dept.roles + LocalAssignmentRole("role_${java.util.UUID.randomUUID()}", "")))
                                        }) { Text("Add role") }
                                    }
                                }
                            }
                            item {
                                Column(verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)) {
                                    OutlinedTextField(
                                        newDepartment, { newDepartment = it }, enabled = !saving,
                                        label = { Text("New department") }, singleLine = true, modifier = Modifier.fillMaxWidth()
                                    )
                                    FilledTonalButton(enabled = !saving && newDepartment.isNotBlank(), onClick = {
                                        departments = departments + LocalDepartment("dept_${java.util.UUID.randomUUID()}", newDepartment.trim(), emptyList())
                                        newDepartment = ""
                                    }) { Text("Add department") }
                                }
                            }
                        }
                        WorkspaceEditorSection.Meetings -> {
                            items(meetings, key = { it.id }) { meeting ->
                                OutlinedCard {
                                    Column(
                                        Modifier.fillMaxWidth().padding(SchedulerSpacing.large),
                                        verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
                                    ) {
                                        WorkspaceEntryField("Meeting name", meeting.label, meeting.active, saving,
                                            onChange = { updateMeeting(meeting.copy(label = it)) },
                                            onToggle = { updateMeeting(meeting.copy(active = !meeting.active)) },
                                            onRemove = { meetings = meetings.filterNot { it.id == meeting.id } })
                                        FlowRow(horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                                            WorkspaceDayPicker(meeting.dayOfWeek, !saving) { updateMeeting(meeting.copy(dayOfWeek = it)) }
                                            WorkspaceTimePicker(meeting.time, !saving) { updateMeeting(meeting.copy(time = it)) }
                                        }
                                        if (groupCount > 0) {
                                            Text("Eligible groups", style = MaterialTheme.typography.titleSmall)
                                            FlowRow(horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                                                (1..groupCount).forEach { group ->
                                                    val selected = group in meeting.eligibleGroups
                                                    FilterChip(
                                                        selected = selected,
                                                        enabled = !saving,
                                                        onClick = {
                                                            val groups = if (selected) meeting.eligibleGroups - group else meeting.eligibleGroups + group
                                                            updateMeeting(meeting.copy(eligibleGroups = groups))
                                                        },
                                                        label = { Text("Group $group") }
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            item {
                                Column(verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)) {
                                    OutlinedTextField(
                                        newMeeting, { newMeeting = it }, enabled = !saving,
                                        label = { Text("New meeting name") }, singleLine = true, modifier = Modifier.fillMaxWidth()
                                    )
                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                                        WorkspaceDayPicker(newMeetingDay, !saving) { newMeetingDay = it }
                                        WorkspaceTimePicker(newMeetingTime, !saving) { newMeetingTime = it }
                                    }
                                    FilledTonalButton(
                                        enabled = !saving && newMeeting.isNotBlank() && newMeetingDay in 1..7 && newMeetingTime.isNotBlank(),
                                        onClick = {
                                            meetings = meetings + LocalMeetingRule(
                                                "meeting_${java.util.UUID.randomUUID()}", newMeeting.trim(),
                                                newMeetingDay, newMeetingTime, (1..groupCount).toSet()
                                            )
                                            newMeeting = ""
                                            newMeetingDay = 0
                                            newMeetingTime = ""
                                        }
                                    ) { Text("Add meeting") }
                                    if (newMeeting.isNotBlank() || newMeetingDay != 0 || newMeetingTime.isNotBlank()) {
                                        TextButton(enabled = !saving, onClick = {
                                            newMeeting = ""
                                            newMeetingDay = 0
                                            newMeetingTime = ""
                                        }) { Text("Clear new meeting") }
                                    }
                                }
                            }
                        }
                    }
                }
                HorizontalDivider()
                error?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(horizontal = SchedulerSpacing.large, vertical = SchedulerSpacing.small))
                }
                SchedulerDialogActions(Modifier.padding(SchedulerSpacing.medium)) {
                    TextButton(enabled = !saving, onClick = onDismiss) { Text("Cancel") }
                    Button(enabled = !saving, onClick = {
                        val cleanDepartments = departments.map { dept ->
                            dept.copy(label = dept.label.trim(), roles = dept.roles.map { it.copy(label = it.label.trim()) })
                        }
                        val cleanMeetings = meetings.map { meeting ->
                            meeting.copy(label = meeting.label.trim(), eligibleGroups = meeting.eligibleGroups.filter { it in 1..groupCount }.toSet())
                        }
                        val invalidDepartment = cleanDepartments.any { it.label.isBlank() || it.roles.any { role -> role.label.isBlank() } }
                        val invalidMeeting = cleanMeetings.any { it.label.isBlank() || (groupCount > 0 && it.eligibleGroups.isEmpty()) }
                        when {
                            newDepartment.isNotBlank() -> {
                                section = WorkspaceEditorSection.Departments
                                error = "Add the new department or clear its name before saving."
                            }
                            newMeeting.isNotBlank() || newMeetingDay != 0 || newMeetingTime.isNotBlank() -> {
                                section = WorkspaceEditorSection.Meetings
                                error = "Add the new meeting or clear its details before saving."
                            }
                            invalidDepartment -> {
                                section = WorkspaceEditorSection.Departments
                                error = "Enter a name for each department and role."
                            }
                            invalidMeeting -> {
                                section = WorkspaceEditorSection.Meetings
                                error = "Enter a name and select eligible groups for each meeting."
                            }
                            else -> {
                                saving = true
                                error = null
                                scope.launch {
                                    try {
                                        onSave(LocalWorkspaceConfig(groupCount, cleanDepartments, cleanMeetings))
                                        onDismiss()
                                    } catch (cancelled: kotlinx.coroutines.CancellationException) {
                                        throw cancelled
                                    } catch (failure: Exception) {
                                        error = failure.message ?: "Could not save workspace setup."
                                    } finally {
                                        saving = false
                                    }
                                }
                            }
                        }
                    }) {
                        if (saving) SchedulerProgressIndicator(size = 18.dp, label = "Saving workspace setup")
                        else Text("Save setup")
                    }
                }
            }
        }
    }
}

@Composable
private fun WorkspaceEntryField(
    label: String, value: String, active: Boolean, saving: Boolean,
    onChange: (String) -> Unit, onToggle: () -> Unit, onRemove: () -> Unit
) {
    var menuOpen by remember { mutableStateOf(false) }
    Row(verticalAlignment = Alignment.CenterVertically) {
        OutlinedTextField(
            value, onChange, enabled = !saving, modifier = Modifier.weight(1f),
            singleLine = true, label = { Text(label) },
            supportingText = if (active) null else ({ Text("Archived") })
        )
        Box {
            IconButton(enabled = !saving, onClick = { menuOpen = true }) {
                Icon(MaterialSymbol("more_horiz"), "$label options")
            }
            DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                DropdownMenuItem(text = { Text(if (active) "Archive" else "Restore") }, onClick = {
                    menuOpen = false
                    onToggle()
                })
                DropdownMenuItem(text = { Text("Remove", color = MaterialTheme.colorScheme.error) }, onClick = {
                    menuOpen = false
                    onRemove()
                })
            }
        }
    }
}

@Composable
private fun WorkspaceDayPicker(day: Int, enabled: Boolean, onChange: (Int) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(enabled = enabled, onClick = { expanded = true }) {
            Text(if (day in 1..7) dayName(day) else "Choose day")
            Icon(MaterialSymbol("chevron-down"), null, Modifier.size(18.dp))
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            (1..7).forEach { option ->
                DropdownMenuItem(text = { Text(dayName(option)) }, onClick = { expanded = false; onChange(option) })
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WorkspaceTimePicker(value: String, enabled: Boolean, onChange: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    OutlinedButton(enabled = enabled, onClick = { open = true }) {
        Text(if (value.isBlank()) "Choose time" else prettyTime(value))
    }
    if (open) {
        val parsed = remember(value) { runCatching { LocalTime.parse(value) }.getOrDefault(LocalTime.of(9, 0)) }
        val time = rememberTimePickerState(initialHour = parsed.hour, initialMinute = parsed.minute)
        SchedulerDialog(onDismissRequest = { open = false }) {
            Surface(shape = MaterialTheme.shapes.extraLarge, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                Column(
                    Modifier.verticalScroll(rememberScrollState()).padding(SchedulerSpacing.large),
                    verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.large)
                ) {
                    Text("Meeting time", style = MaterialTheme.typography.titleLarge)
                    androidx.compose.material3.TimeInput(state = time)
                    SchedulerDialogActions {
                        TextButton(onClick = { open = false }) { Text("Cancel") }
                        Button(onClick = {
                            onChange(LocalTime.of(time.hour, time.minute).format(DateTimeFormatter.ofPattern("HH:mm")))
                            open = false
                        }) { Text("Set time") }
                    }
                }
            }
        }
    }
}

private fun dayName(day: Int): String = when(day) { 1->"Monday";2->"Tuesday";3->"Wednesday";4->"Thursday";5->"Friday";6->"Saturday";7->"Sunday";else->"Day" }

@Composable
private fun GenerateDialogContent(onConfirm: () -> Unit) { Text("Review the generated draft before applying it.") }

@Composable
private fun SettingSection(title: String, subtitle: String, icon: String, open: Boolean, onClick: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceContainer,
        modifier = Modifier.fillMaxWidth().padding(bottom = SchedulerSpacing.small)
    ) {
        Column {
            ListItem(
                headlineContent = { Text(title) },
                supportingContent = { Text(subtitle) },
                leadingContent = { Icon(MaterialSymbol(icon), null) },
                trailingContent = { Icon(MaterialSymbol(if (open) "chevron-down" else "chevron-right"), null) },
                modifier = Modifier.clickable(onClickLabel = if (open) "Collapse" else "Expand", onClick = onClick),
                colors = ListItemDefaults.colors(containerColor = Color.Transparent)
            )
            if (open) Column(
                Modifier.padding(horizontal = SchedulerSpacing.large).padding(bottom = SchedulerSpacing.large),
                content = content
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ProfileSheet(
    user: UserInfo,
    photo: ImageBitmap?,
    onDismiss: () -> Unit,
    onSave: suspend (String) -> Unit,
    onSignOut: () -> Unit,
    onRequestPhoto: () -> Unit
) {
    var name by remember(user.id, user.displayName) { mutableStateOf(user.displayName) }
    var editingName by remember(user.id) { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val focusRequester = remember { androidx.compose.ui.focus.FocusRequester() }
    val keyboard = androidx.compose.ui.platform.LocalSoftwareKeyboardController.current
    LaunchedEffect(editingName) {
        if (editingName) {
            focusRequester.requestFocus()
            keyboard?.show()
        }
    }
    val sheet = rememberModalBottomSheetState(
        skipPartiallyExpanded = true,
        confirmValueChange = { !saving || it != SheetValue.Hidden }
    )
    ModalBottomSheet(
        onDismissRequest = { if (!saving) onDismiss() },
        sheetState = sheet,
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow
    ) {
        Column(
            Modifier.fillMaxWidth().imePadding()
                .padding(horizontal = SchedulerSpacing.xLarge).padding(bottom = SchedulerSpacing.large),
            verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)
        ) {
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)) {
                Text("Profile", style = MaterialTheme.typography.headlineSmall)
                ListItem(
                    headlineContent = { Text(user.displayName, style = MaterialTheme.typography.titleMedium) },
                    supportingContent = { Text(roleLabel(user.role)) },
                    leadingContent = { Avatar(user.displayName, 56.dp, photo) },
                    colors = ListItemDefaults.colors(containerColor = Color.Transparent)
                )
                FilledTonalButton(enabled = !saving, onClick = onRequestPhoto) {
                    Text(if (photo == null) "Add photo" else "Change photo")
                }
                if (editingName) {
                    OutlinedTextField(
                        value = name, onValueChange = { name = it; error = null },
                        label = { Text("Display name") }, singleLine = true, enabled = !saving,
                        isError = error != null,
                        supportingText = error?.let { message -> { Text(message) } },
                        modifier = Modifier.fillMaxWidth().focusRequester(focusRequester)
                    )
                } else {
                    TextButton(onClick = { editingName = true }) { Text("Edit display name") }
                    HorizontalDivider()
                    TextButton(
                        onClick = onSignOut,
                        colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)
                    ) { Text("Sign out") }
                }
            }
            if (editingName) {
                SchedulerDialogActions {
                    TextButton(enabled = !saving, onClick = {
                        editingName = false
                        name = user.displayName
                        error = null
                        keyboard?.hide()
                    }) { Text("Cancel") }
                    Button(enabled = !saving && name.trim() != user.displayName, onClick = {
                        val trimmed = name.trim()
                        if (trimmed.length !in 2..60) {
                            error = "Display name must contain 2–60 characters."
                        } else {
                            saving = true
                            scope.launch {
                                try {
                                    onSave(trimmed)
                                    editingName = false
                                    keyboard?.hide()
                                } catch (cancelled: kotlinx.coroutines.CancellationException) {
                                    throw cancelled
                                } catch (failure: Exception) {
                                    error = failure.message ?: "Could not update profile."
                                } finally {
                                    saving = false
                                }
                            }
                        }
                    }) {
                        if (saving) SchedulerProgressIndicator(size = 18.dp, label = "Saving display name")
                        else Text("Save")
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AssignmentPickerSheet(
    meeting: Meeting, slot: Slot, candidates: List<Person>, department: String,
    onDismiss: () -> Unit, onSelect: suspend (Person?) -> Unit
) {
    var query by remember(meeting.date, meeting.type, slot.department, slot.key) { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val filtered = candidates.filter { it.name.contains(query.trim(), ignoreCase = true) }

    fun select(person: Person?) {
        if (saving) return
        if (slot.personId == person?.id) {
            onDismiss()
            return
        }
        saving = true
        error = null
        scope.launch {
            try {
                onSelect(person)
            } catch (cancelled: kotlinx.coroutines.CancellationException) {
                throw cancelled
            } catch (failure: Exception) {
                error = failure.message ?: "Could not save assignment."
            } finally {
                saving = false
            }
        }
    }

    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true, confirmValueChange = { !saving || it != SheetValue.Hidden })
    ModalBottomSheet(
        onDismissRequest = { if (!saving) onDismiss() },
        sheetState = sheet,
        containerColor = MaterialTheme.colorScheme.surfaceContainerLow
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxWidth().heightIn(max = (LocalConfiguration.current.screenHeightDp * .78f).dp),
            contentPadding = PaddingValues(bottom = SchedulerSpacing.large)
        ) {
            item {
                Column(
                    Modifier.fillMaxWidth().padding(horizontal = SchedulerSpacing.xLarge),
                    verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)
                ) {
                    Text(slot.label, style = MaterialTheme.typography.headlineSmall)
                    Text("${meetingTitle(meeting)} · ${friendlyDate(meeting.date)} · $department",
                        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(
                        value = query, onValueChange = { query = it }, enabled = !saving,
                        label = { Text("Search eligible people") },
                        leadingIcon = { Icon(MaterialSymbol("search"), null) },
                        singleLine = true, modifier = Modifier.fillMaxWidth()
                    )
                    if (saving) LinearProgressIndicator(Modifier.fillMaxWidth())
                    error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
                }
            }
            item {
                AssignmentChoiceRow("Unassigned", "Leave this position empty", slot.personId == null, !saving) { select(null) }
            }
            if (filtered.isEmpty()) item {
                Text(
                    if (query.isBlank()) "No eligible people for this assignment" else "No people match your search",
                    Modifier.padding(horizontal = SchedulerSpacing.xLarge, vertical = SchedulerSpacing.medium),
                    style = MaterialTheme.typography.bodyMedium
                )
            }
            items(filtered, key = { it.id }) { person ->
                AssignmentChoiceRow(person.name, "Group ${person.group}", slot.personId == person.id, !saving, person) { select(person) }
            }
        }
    }
}

@Composable
private fun AssignmentChoiceRow(
    title: String, subtitle: String, selected: Boolean, enabled: Boolean, person: Person? = null,
    onClick: () -> Unit
) {
    ListItem(
        headlineContent = { Text(title) },
        supportingContent = { Text(subtitle) },
        leadingContent = person?.let { { Avatar(it.name, SchedulerSpacing.avatarSize) } },
        trailingContent = if (selected) ({ Icon(MaterialSymbol("check"), null) }) else null,
        modifier = Modifier.selectable(selected = selected, enabled = enabled, role = Role.RadioButton, onClick = onClick),
        colors = ListItemDefaults.colors(
            containerColor = if (selected) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent
        )
    )
}

private val accountPages = listOf("Home", "Schedule Calendar", "Manage Schedule", "People Directory", "Reports", "Task Review", "Export Studio", "Settings & Accounts")
private fun canonicalPage(page: String) = when(page) { "Schedule" -> "Manage Schedule"; "Top Performers" -> "Reports"; "Settings & accounts" -> "Settings & Accounts"; else -> page }
private fun accountVisiblePages(permissions: String): Set<String> {
    val parsed=runCatching { JSONObject(permissions) }.getOrElse { JSONObject() }
    val pages=parsed.optJSONArray("pages") ?: return accountPages.toSet()
    return (0 until pages.length()).map { pages.optString(it) }.filter { it in accountPages }.toSet()+"Home"
}
private fun accountCanOpenPage(user: UserInfo?, page: String): Boolean {
    if(user==null)return false
    if(user.role=="admin")return true
    val canonical=canonicalPage(page)
    if(canonical=="Task Review" && user.role!="assistant")return false
    return canonical in accountVisiblePages(user.permissions)
}
@Composable
private fun AccountPageAccessDialog(account: ManagedUser,onDismiss:()->Unit,onSave:suspend(Set<String>)->Unit) {
    var pages by remember(account.id) { mutableStateOf(accountVisiblePages(account.permissions)) }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope=rememberCoroutineScope()
    SchedulerDialog(onDismissRequest={if(!saving)onDismiss()}) {
        Card(Modifier.fillMaxWidth().heightIn(max=(LocalConfiguration.current.screenHeightDp*.85f).dp),shape=MaterialTheme.shapes.extraLarge,colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)) {
            Column(Modifier.fillMaxWidth().padding(SchedulerSpacing.xLarge)) {
                Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)) {
                    Icon(MaterialSymbol("tune"),null,tint=MaterialTheme.colorScheme.primary)
                    Text("Page access",style = MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                    Text("Home is always available. Role permissions still apply.",style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                    accountPages.filter { it != "Home" && (it != "Task Review" || account.role == "assistant") }.forEach { page ->
                        Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically) {
                            Text(uiPageTitle(page),Modifier.weight(1f),style = MaterialTheme.typography.bodyMedium)
                            Switch(checked=page in pages,enabled=!saving,onCheckedChange={checked -> pages=if(checked)pages+page else pages-page},colors=appSwitchColors())
                        }
                    }
                    error?.let { Text(it,color=MaterialTheme.colorScheme.error,style = MaterialTheme.typography.bodySmall) }
                }
                SchedulerDialogActions(Modifier.padding(top = SchedulerSpacing.small)) {
                    TextButton(onClick=onDismiss,enabled=!saving){Text("Cancel")}
                    Button(enabled=!saving,onClick={saving=true;scope.launch { try { onSave(pages);onDismiss() } catch(e:Exception){error=e.message ?: "Could not save page access."} finally{saving=false} }}) {
                        Icon(MaterialSymbol("check"),null,Modifier.size(17.dp));Spacer(Modifier.width(6.dp));Text(if(saving)"Saving…" else "Save")
                    }
                }
            }
        }
    }
}

@Composable
private fun AccountPasswordResetDialog(account: ManagedUser,onDismiss:()->Unit,onReset:suspend(String,String)->Unit) {
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope=rememberCoroutineScope()
    SchedulerDialog(onDismissRequest={if(!saving)onDismiss()}) {
        Card(shape=MaterialTheme.shapes.extraLarge,colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)) {
            Column(Modifier.fillMaxWidth().padding(SchedulerSpacing.xLarge)) {
                Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(SchedulerSpacing.medium)) {
                    Text("Reset password",style = MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                    Text("Set a new password for ${account.displayName}. They will need to sign in again on all devices.",style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant)
                    PasswordField(password,{password=it;error=null},"New password",Modifier.fillMaxWidth(),supportingText="10–200 characters")
                    PasswordField(confirm,{confirm=it;error=null},"Confirm password",Modifier.fillMaxWidth())
                    error?.let { Text(it,color=MaterialTheme.colorScheme.error,style = MaterialTheme.typography.bodySmall) }
                }
                SchedulerDialogActions(Modifier.padding(top = SchedulerSpacing.small)) {
                    TextButton(enabled=!saving,onClick=onDismiss){Text("Cancel")}
                    Button(enabled=!saving,onClick={
                        when {
                            password.length !in 10..200 -> error="Password must contain 10–200 characters."
                            password!=confirm -> error="Password confirmation does not match."
                            else -> { saving=true; scope.launch { try { onReset(password,confirm); onDismiss() } catch(e:Exception) { error=e.message ?: "Could not reset password." } finally { saving=false } } }
                        }
                    }) { if(saving) SchedulerProgressIndicator(size = 18.dp) else Text("Reset") }
                }
            }
        }
    }
}

@Composable
private fun AccountCreateDialog(onDismiss: () -> Unit, onCreate: suspend (String, String, String, String, String, List<String>, List<String>) -> Unit) {
    var displayName by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var role by remember { mutableStateOf("assistant") }
    var departments by remember { mutableStateOf(setOf("mic")) }
    var actions by remember { mutableStateOf(setOf("view", "edit", "preview", "apply", "export")) }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val departmentOptions = listOf("mic" to "Mic Men", "av" to "Audio / Video", "attendant" to "Platform")
    val actionOptions = listOf("view" to "View", "edit" to "Edit", "preview" to "Preview", "apply" to "Apply", "export" to "Export")

    SchedulerDialog(onDismissRequest={if(!saving)onDismiss()},properties=DialogProperties(usePlatformDefaultWidth=false)) {
        Surface(
            Modifier.fillMaxWidth().heightIn(max=760.dp),
            shape=MaterialTheme.shapes.extraLarge, color=MaterialTheme.colorScheme.surface,
            border=androidx.compose.foundation.BorderStroke(1.dp,MaterialTheme.colorScheme.outlineVariant), tonalElevation=8.dp
        ) {
            Column {
                Row(Modifier.fillMaxWidth().padding(start=20.dp,end=12.dp,top=17.dp,bottom=13.dp),verticalAlignment=Alignment.CenterVertically) {
                    Text("Add account", Modifier.weight(1f), style = MaterialTheme.typography.titleLarge)
                    IconButton(onClick={if(!saving)onDismiss()}) { Icon(MaterialSymbol("close"),"Close",tint=MaterialTheme.colorScheme.onSurfaceVariant) }
                }
                HorizontalDivider(color=MaterialTheme.colorScheme.outlineVariant)
                Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal=20.dp,vertical=15.dp),verticalArrangement=Arrangement.spacedBy(9.dp)) {
                    Text("Account details", style = MaterialTheme.typography.titleSmall, color=MaterialTheme.colorScheme.onSurfaceVariant)
                    OutlinedTextField(displayName,{displayName=it;error=null},label={Text("Display name")},singleLine=true,modifier=Modifier.fillMaxWidth())
                    OutlinedTextField(username,{username=it;error=null},label={Text("Username")},supportingText={Text("3–40 letters, numbers, dot, underscore, or hyphen")},singleLine=true,modifier=Modifier.fillMaxWidth())
                    Text("Account type", style = MaterialTheme.typography.titleSmall, color=MaterialTheme.colorScheme.onSurfaceVariant,modifier=Modifier.padding(top=2.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(SchedulerSpacing.small)) {
                        FilterChip(
                            selected = role == "assistant",
                            onClick = { role = "assistant"; actions = setOf("view", "edit", "preview", "apply", "export") },
                            label = { Text("Department editor") }
                        )
                        FilterChip(
                            selected = role == "viewer",
                            onClick = { role = "viewer"; actions = setOf("view", "export") },
                            label = { Text("Viewer") }
                        )
                    }
                    Text("Departments", style = MaterialTheme.typography.titleSmall, color=MaterialTheme.colorScheme.onSurfaceVariant,modifier=Modifier.padding(top=2.dp))
                    Column(Modifier.clip(MaterialTheme.shapes.medium).background(MaterialTheme.colorScheme.surfaceVariant).padding(horizontal=10.dp,vertical=4.dp)) {
                        departmentOptions.forEach { (key,label) -> Row(Modifier.fillMaxWidth().heightIn(min=40.dp).clickable { departments=if(key in departments)departments-key else departments+key },verticalAlignment=Alignment.CenterVertically) { Checkbox(key in departments,{checked->departments=if(checked)departments+key else departments-key}); Text(label,Modifier.weight(1f),style = MaterialTheme.typography.bodyMedium) } }
                    }
                    Text("Allowed actions", style = MaterialTheme.typography.titleSmall, color=MaterialTheme.colorScheme.onSurfaceVariant,modifier=Modifier.padding(top=2.dp))
                    Column(Modifier.clip(MaterialTheme.shapes.medium).background(MaterialTheme.colorScheme.surfaceVariant).padding(horizontal=10.dp,vertical=4.dp)) {
                        actionOptions.forEach { (key,label) ->
                            val enabled=role=="assistant"||key in listOf("view","export")
                            Row(Modifier.fillMaxWidth().heightIn(min=38.dp).clickable(enabled=enabled){actions=if(key in actions)actions-key else actions+key},verticalAlignment=Alignment.CenterVertically) {
                                Checkbox(key in actions,{checked->if(enabled)actions=if(checked)actions+key else actions-key},enabled=enabled)
                                Text(label,Modifier.weight(1f),style = MaterialTheme.typography.bodyMedium,color=if(enabled)MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    Text("Sign-in password", style = MaterialTheme.typography.titleSmall, color=MaterialTheme.colorScheme.onSurfaceVariant,modifier=Modifier.padding(top=2.dp))
                    PasswordField(password,{password=it;error=null},"Password",modifier=Modifier.fillMaxWidth(),supportingText="At least 10 characters")
                    PasswordField(confirm,{confirm=it;error=null},"Confirm password",modifier=Modifier.fillMaxWidth())
                    error?.let { Text(it,color=MaterialTheme.colorScheme.error,style = MaterialTheme.typography.bodySmall) }
                }
                HorizontalDivider(color=MaterialTheme.colorScheme.outlineVariant)
                SchedulerDialogActions(Modifier.padding(horizontal = SchedulerSpacing.xLarge, vertical = SchedulerSpacing.small)) {
                    TextButton(enabled=!saving,onClick=onDismiss){Text("Cancel")}
                    Button(enabled=!saving,onClick={
                        val normalizedUsername=username.trim()
                        when {
                            displayName.trim().length !in 2..60 -> error="Display name must contain 2–60 characters."
                            !Regex("^[A-Za-z0-9._-]{3,40}$").matches(normalizedUsername) -> error="Username must be 3–40 characters and use letters, numbers, dot, underscore, or hyphen."
                            password.length < 10 -> error="Password must contain at least 10 characters."
                            password != confirm -> error="Password confirmation does not match."
                            departments.isEmpty() -> error="Select at least one department."
                            actions.isEmpty() -> error="Select at least one allowed action."
                            else -> { saving=true; error=null; scope.launch { try { onCreate(normalizedUsername,displayName.trim(),password,confirm,role,departments.toList(),actions.toList()); onDismiss() } catch(e:Exception) { error=e.message ?: "Could not create account." } finally { saving=false } } }
                        }
                    },shape=MaterialTheme.shapes.small,contentPadding=PaddingValues(horizontal=18.dp,vertical=10.dp)){if(saving)SchedulerProgressIndicator(size = 17.dp)else Text("Create account")}
                }
            }
        }
    }
}

@Composable
private fun PasswordField(value:String,onValueChange:(String)->Unit,label:String,modifier:Modifier=Modifier,supportingText:String?=null){
    var visible by remember(label){mutableStateOf(false)}
    OutlinedTextField(value,onValueChange,label={Text(label)},singleLine=true,visualTransformation=if(visible)VisualTransformation.None else PasswordVisualTransformation(),trailingIcon={IconButton(onClick={visible=!visible}){Icon(MaterialSymbol(if(visible)"eye-off" else "eye"),if(visible)"Hide password" else "Show password",tint=MaterialTheme.colorScheme.onSurfaceVariant)}},supportingText=supportingText?.let{ { Text(it) } },modifier=modifier)
}

@Composable
private fun PreferenceRow(icon: String, title: String, subtitle: String, trailing: @Composable () -> Unit) {
    ListItem(
        headlineContent = { Text(title) },
        supportingContent = { Text(subtitle) },
        leadingContent = { Icon(MaterialSymbol(icon), null) },
        trailingContent = trailing,
        colors = ListItemDefaults.colors(containerColor = Color.Transparent)
    )
}

@Composable
private fun appSwitchColors() = SwitchDefaults.colors(
    checkedThumbColor = MaterialTheme.colorScheme.onPrimary,
    checkedTrackColor = MaterialTheme.colorScheme.primary,
    checkedBorderColor = MaterialTheme.colorScheme.primary,
    uncheckedThumbColor = MaterialTheme.colorScheme.surface,
    uncheckedTrackColor = MaterialTheme.colorScheme.outlineVariant,
    uncheckedBorderColor = MaterialTheme.colorScheme.outlineVariant
)
@Composable
private fun MetricCard(value:String,label:String,modifier:Modifier=Modifier){Card(modifier,shape=MaterialTheme.shapes.medium,colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surfaceContainerLow),border=androidx.compose.foundation.BorderStroke(1.dp,MaterialTheme.colorScheme.outlineVariant.copy(alpha=.7f))){Column(Modifier.padding(SchedulerSpacing.cardPadding)){Text(value,style = MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold);Text(label,style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.onSurfaceVariant,modifier=Modifier.padding(top=3.dp))}}}
@Composable
private fun RowCard(
    icon: String? = null,
    title: String,
    subtitle: String,
    trailing: String? = null,
    photoName: String? = null,
    photo: ImageBitmap? = null,
    onClick: (() -> Unit)? = null
) {
    val shape = MaterialTheme.shapes.medium
    ListItem(
        headlineContent = { Text(title) },
        supportingContent = { Text(subtitle) },
        leadingContent = when {
            photoName != null -> ({ Avatar(photoName, SchedulerSpacing.avatarSize, photo) })
            icon != null -> ({ Icon(MaterialSymbol(icon), null) })
            else -> null
        },
        trailingContent = when {
            trailing != null -> ({ Text(trailing, style = MaterialTheme.typography.labelMedium) })
            onClick != null -> ({ Icon(MaterialSymbol("chevron-right"), null) })
            else -> null
        },
        modifier = Modifier.fillMaxWidth().padding(bottom = SchedulerSpacing.xSmall).clip(shape)
            .then(if (onClick == null) Modifier else Modifier.clickable(onClick = onClick)),
        colors = ListItemDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainer)
    )
}

@Composable
private fun SectionTitle(title:String,action:String,onAction:()->Unit){Row(Modifier.fillMaxWidth().padding(top=SchedulerSpacing.xLarge,bottom=SchedulerSpacing.small),verticalAlignment=Alignment.CenterVertically){Text(title,Modifier.weight(1f),style = MaterialTheme.typography.titleMedium,fontWeight=FontWeight.Bold,color=MaterialTheme.colorScheme.onSurface);TextButton(onClick=onAction,contentPadding=PaddingValues(horizontal=SchedulerSpacing.small,vertical=6.dp)){Text(action,style = MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.primary)}}}
@Composable
private fun Avatar(name:String,size:androidx.compose.ui.unit.Dp=36.dp,photo:ImageBitmap?=null){Box(Modifier.size(size).clip(CircleShape).background(MaterialTheme.colorScheme.secondaryContainer),contentAlignment=Alignment.Center){if(photo!=null) Image(photo,contentDescription="Profile photo",modifier=Modifier.fillMaxSize().clip(CircleShape)) else Text(name.firstOrNull()?.uppercase()?:"?",style = MaterialTheme.typography.bodySmall,color=MaterialTheme.colorScheme.primary,fontWeight=FontWeight.Bold)}}
@Composable
private fun EmptyCard(text:String){Card(Modifier.fillMaxWidth(),shape=MaterialTheme.shapes.medium,colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surfaceContainerLow),border=androidx.compose.foundation.BorderStroke(1.dp,MaterialTheme.colorScheme.outlineVariant)){Text(text,Modifier.padding(SchedulerSpacing.xLarge),style = MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)}}

private fun syncTimeLabel(value: String?): String? = value?.let { raw ->
    runCatching { java.time.Instant.parse(raw).atZone(java.time.ZoneId.systemDefault()).format(DateTimeFormatter.ofPattern("MMM d · h:mm a")) }.getOrNull()
}

@Composable
private fun SyncStatusRow(store: AppStore) {
    val subtitle = when {
        store.localMode -> "Changes are saved on this device"
        store.loading.value -> "Syncing your congregation workspace"
        !store.online.value -> if (store.data.value != null) "Offline · showing the last loaded schedule" else "Offline · connect to load the schedule"
        store.error.value != null -> "Sync needs attention · last updated ${syncTimeLabel(store.lastSyncedAt.value) ?: "not yet"}"
        syncTimeLabel(store.lastSyncedAt.value) != null -> "Last synced ${syncTimeLabel(store.lastSyncedAt.value)}"
        else -> "Connected · ready to sync"
    }
    val icon = when {
        store.localMode -> "database"
        store.loading.value -> "sync"
        !store.online.value || store.error.value != null -> "cloud-off"
        else -> "cloud-done"
    }
    val tint = if (!store.localMode && (!store.online.value || store.error.value != null)) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
    Row(Modifier.padding(top = 9.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (store.loading.value && !store.localMode) SchedulerProgressIndicator(size = 13.dp, color = tint)
        else Icon(MaterialSymbol(icon), null, Modifier.size(15.dp), tint = tint)
        Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun OfflineStatusBanner(lastSyncedAt: String?) {
    Surface(color = MaterialTheme.colorScheme.errorContainer, contentColor = MaterialTheme.colorScheme.onErrorContainer) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            Icon(MaterialSymbol("cloud-off"), null, Modifier.size(18.dp))
            Column {
                Text("Offline · changes cannot sync right now", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                Text(if (lastSyncedAt == null) "Connect to load the latest workspace." else "Last successful sync: ${syncTimeLabel(lastSyncedAt) ?: "unknown"}", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun LoadingStatePanel(title: String, description: String, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        SchedulerProgressIndicator(label = title)
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 14.dp))
        Text(description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 5.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
    }
}

@Composable
private fun StatePanel(icon: String, title: String, description: String, modifier: Modifier = Modifier, isError: Boolean = false, actionLabel: String? = null, onAction: (() -> Unit)? = null) {
    val iconColor = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
    Column(modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Box(Modifier.size(58.dp).clip(CircleShape).background(if (isError) MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.secondaryContainer), contentAlignment = Alignment.Center) {
            Icon(MaterialSymbol(icon), null, modifier = Modifier.size(28.dp), tint = if (isError) MaterialTheme.colorScheme.onErrorContainer else iconColor)
        }
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 13.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        Text(description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 5.dp).fillMaxWidth(.88f), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        if (actionLabel != null && onAction != null) {
            FilledTonalButton(onClick = onAction, modifier = Modifier.padding(top = 13.dp), shape = MaterialTheme.shapes.medium) { Text(actionLabel) }
        }
    }
}

private fun roleLabel(role:String)=when(role){"admin"->"Administrator";"assistant"->"Department Editor";else->"Viewer"}
private fun canEditSlot(user: UserInfo?, department: String): Boolean {
    if (user?.role == "admin") return true
    if (user?.role != "assistant") return false
    val permissions = try { JSONObject(user.permissions) } catch (_: Exception) { JSONObject() }
    val departments = permissions.optJSONArray("departments")
    val actions = permissions.optJSONArray("actions")
    val mayApply = actions != null && (0 until actions.length()).any { actions.optString(it) in setOf("preview", "apply", "edit") }
    val hasDepartment = departments == null || (0 until departments.length()).any { departments.optString(it) == department }
    return mayApply && hasDepartment
}
private fun Slot.isAssigned(): Boolean = !personId.isNullOrBlank()
private fun deptLabel(dept:String)=when(dept){"mic"->"Mic Men";"av"->"Audio / Video";"attendant"->"Platform";else->dept}
private fun slotIcon(slot: Slot): String = when (slot.department) {
    "mic" -> "mic"
    "av" -> if (slot.key.contains("video", ignoreCase = true) || slot.label.contains("video", ignoreCase = true)) "camera" else "audio-lines"
    else -> "podium"
}
private fun meetingLabel(type:String)=when(type){"thursday"->"Thursday";"saturday"->"Saturday";"sunday"->"Sunday";else->type.replace('_',' ').split(' ').joinToString(" "){it.replaceFirstChar(Char::uppercase)}}
private fun meetingTitle(meeting: Meeting): String = meeting.displayLabel?.takeIf { it.isNotBlank() } ?: meetingLabel(meeting.type)
private fun friendlyDate(date:String)=try{LocalDate.parse(date).format(DateTimeFormatter.ofPattern("MMM d"))}catch(_:Exception){date}
private fun prettyTime(time:String)=try{val parts=time.split(":");val h=parts[0].toInt();val m=parts.getOrElse(1){"00"};"${if(h%12==0)12 else h%12}:$m ${if(h<12)"AM" else "PM"}"}catch(_:Exception){time}
private fun Person.eligibleSummary(config:LocalWorkspaceConfig?=null):String {
    val labels=if(config!=null) config.departments.filter { it.active }.mapNotNull { dept ->
        // Keep renamed built-in roles compatible with both current and older person records.
        val normalized=dept.label.trim().lowercase().replace("&","and").replace(Regex("[^a-z0-9]+")," ")
        val standardEligible=when {
            dept.id=="mic" || normalized in setOf("mic","mic men","microphone","microphones") -> mic
            dept.id=="av" || normalized in setOf("audio video","audio and video","audio","video","audio operator","video operator") -> audio||video
            dept.id=="attendant" || normalized in setOf("platform","platform operator") -> platform
            else -> false
        }
        dept.label.takeIf { standardEligible || dept.id in customDepartmentIds }
    } else buildList { if(mic)add("Mic Men");if(audio||video)add("Audio / Video");if(platform)add("Platform") }
    return labels.distinct().joinToString(" · ").ifBlank { "No eligible assignments" }
}
private fun personEligible(person:Person,meeting:Meeting,slot:Slot):Boolean {
    if(person.status!="active") return false
    if ((meeting.dayOfWeek == 4 || meeting.type=="thursday") && person.noThursday) return false
    val groupEligible = meeting.eligibleGroups?.contains(person.group) ?: when(meeting.type){"thursday"->true;"saturday"->person.group in 5..9;"sunday"->person.group in 1..4;else->true}
    if(!groupEligible) return false
    return when(slot.department){"mic"->person.mic;"av"->if(slot.key.contains("video"))person.video else person.audio;"attendant"->person.platform;else->slot.department in person.customDepartmentIds}
}
private fun shareText(context:android.content.Context,text:String){val intent=Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text);context.startActivity(Intent.createChooser(intent,"Share Schedule"))}

/** Maps the app's semantic icon names to Google's Material Two-Tone icon set. */
private fun MaterialSymbol(name: String): String = when (name) {
    "house" -> "home"
    "log-in" -> "login"
    "log-out" -> "logout"
    "task-alt" -> "assignment_turned_in"
    "arrow-back" -> "arrow_back"
    "camera" -> "photo_camera"
    "circle-check" -> "check_circle"
    "circle-x" -> "cancel"
    "circle-minus" -> "do_not_disturb_on"
    "trophy" -> "trophy"
    "eye" -> "visibility"
    "eye-off" -> "visibility_off"
    "user-plus" -> "person_add"
    "calendar-check" -> "event_available"
    "calendar-off", "event-busy" -> "event_busy"
    "clipboard-check" -> "assignment_turned_in"
    "calendar-days" -> "calendar_month"
    "calendar-range" -> "date_range"
    "clock-3" -> "schedule"
    "users-round" -> "groups"
    "chart", "chart-no-axes-column-increasing" -> "bar_chart"
    "file-down" -> "download"
    "settings", "settings-2", "sliders-horizontal" -> "tune"
    "building", "building-2" -> "apartment"
    "user-round" -> "person"
    "audio-lines" -> "graphic_eq"
    "chevron-right" -> "chevron_right"
    "chevron-left" -> "chevron_left"
    "chevron-down" -> "keyboard_arrow_down"
    "chevron-up" -> "keyboard_arrow_up"
    "filter" -> "filter_list"
    "trash-2" -> "delete"
    "share-2" -> "share"
    "wand-sparkles" -> "auto_awesome"
    "lock-keyhole" -> "lock"
    "award" -> "workspace_premium"
    "moon" -> "dark_mode"
    "sun" -> "light_mode"
    "wifi-off" -> "wifi_off"
    "github" -> "code"
    else -> name.replace('-', '_')
}

/** Single global icon component: every app icon is rendered from Google's Two-Tone vectors. */
@Composable
private fun Icon(
    symbol: String,
    contentDescription: String?,
    modifier: Modifier = Modifier.size(24.dp),
    tint: Color = LocalContentColor.current
) {
    androidx.compose.material3.Icon(
        imageVector = twoToneVector(symbol),
        contentDescription = contentDescription,
        modifier = modifier,
        tint = tint
    )
}

/** Resolves both semantic names and Material Symbol ligatures to a curated Two-Tone vector. */
private fun twoToneVector(name: String): ImageVector = when (name) {
    "login" -> Icons.AutoMirrored.TwoTone.Login
    "arrow_back" -> Icons.AutoMirrored.TwoTone.ArrowBack
    "home", "house" -> Icons.TwoTone.Home
    "logout", "log-out" -> Icons.AutoMirrored.TwoTone.ExitToApp
    "photo_camera", "camera", "camera_alt" -> Icons.TwoTone.PhotoCamera
    "check_circle", "circle-check" -> Icons.TwoTone.CheckCircle
    "cancel", "circle-x" -> Icons.TwoTone.Cancel
    "do_not_disturb_on", "circle-minus" -> Icons.TwoTone.DoNotDisturbOn
    "trophy" -> Icons.TwoTone.EmojiEvents
    "workspace_premium", "award" -> Icons.TwoTone.WorkspacePremium
    "visibility", "eye" -> Icons.TwoTone.Visibility
    "visibility_off", "eye-off" -> Icons.TwoTone.VisibilityOff
    "person_add", "user-plus" -> Icons.TwoTone.PersonAdd
    "event_available", "calendar-check" -> Icons.TwoTone.EventAvailable
    "event_busy", "calendar-off" -> Icons.TwoTone.EventBusy
    "assignment_turned_in", "clipboard-check" -> Icons.TwoTone.AssignmentTurnedIn
    "calendar_month", "calendar-days" -> Icons.TwoTone.CalendarMonth
    "date_range", "calendar-range" -> Icons.TwoTone.DateRange
    "schedule", "clock-3" -> Icons.TwoTone.Schedule
    "groups", "users-round" -> Icons.TwoTone.Groups
    "bar_chart", "chart" -> Icons.TwoTone.BarChart
    "fingerprint" -> Icons.TwoTone.Fingerprint
    "system_update" -> Icons.TwoTone.SystemUpdate
    "download", "file-down" -> Icons.TwoTone.Download
    "archive" -> Icons.TwoTone.Archive
    "unarchive" -> Icons.TwoTone.Unarchive
    "add" -> Icons.TwoTone.Add
    "database" -> Icons.TwoTone.Storage
    "cloud" -> Icons.TwoTone.Cloud
    "cloud_done" -> Icons.TwoTone.CloudDone
    "cloud_off" -> Icons.TwoTone.CloudOff
    "sync" -> Icons.TwoTone.Sync
    "upload" -> Icons.TwoTone.Upload
    "settings" -> Icons.TwoTone.Settings
    "tune", "settings-2", "sliders-horizontal" -> Icons.TwoTone.Tune
    "error" -> Icons.TwoTone.ErrorOutline
    "palette" -> Icons.TwoTone.Palette
    "notifications" -> Icons.TwoTone.Notifications
    "apartment", "building", "building-2" -> Icons.TwoTone.Apartment
    "person", "user-round" -> Icons.TwoTone.Person
    "graphic_eq", "audio-lines" -> Icons.TwoTone.GraphicEq
    "podium", "platform" -> Icons.TwoTone.CoPresent
    "chevron_right" -> Icons.TwoTone.ChevronRight
    "chevron_left" -> Icons.TwoTone.ChevronLeft
    "keyboard_arrow_down", "chevron-down" -> Icons.TwoTone.KeyboardArrowDown
    "keyboard_arrow_up", "chevron-up" -> Icons.TwoTone.KeyboardArrowUp
    "filter_list", "filter" -> Icons.TwoTone.FilterList
    "delete", "trash-2" -> Icons.TwoTone.Delete
    "share", "share-2" -> Icons.TwoTone.Share
    "edit", "edit-note" -> Icons.TwoTone.Edit
    "auto_awesome", "wand-sparkles" -> Icons.TwoTone.AutoAwesome
    "block" -> Icons.TwoTone.Block
    "lock", "lock-keyhole" -> Icons.TwoTone.Lock
    "dark_mode", "moon" -> Icons.TwoTone.DarkMode
    "light_mode", "sun" -> Icons.TwoTone.LightMode
    "wifi_off" -> Icons.TwoTone.WifiOff
    "code", "github" -> Icons.TwoTone.Code
    "mic" -> Icons.TwoTone.Mic
    "event", "calendar" -> Icons.TwoTone.Event
    "more_horiz" -> Icons.TwoTone.MoreHoriz
    "menu" -> Icons.TwoTone.Menu
    "search" -> Icons.TwoTone.Search
    "close" -> Icons.TwoTone.Close
    "check" -> Icons.TwoTone.Check
    else -> Icons.TwoTone.Info
}






