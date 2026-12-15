<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, useId, watch } from 'vue'
import { getAuthContextVersion } from '@/api/http'
import { canonicalContestImage, type ContestDetail, type ContestEntryInput } from '@/api/v3-contests'
import { uploadV3Files } from '@/api/v3-uploads'
import { useAuthStore } from '@/stores/auth'
import { formatUploadLimit, imageUploadAccept, validateEditorFile } from '@/utils/editorUpload'

const props = defineProps<{ detail: ContestDetail; disabled: boolean; draft?: ContestEntryInput | null }>()
const emit = defineEmits<{ submit: [input: ContestEntryInput] }>()
const auth = useAuthStore()
const uid = useId()
const titleField = ref<HTMLInputElement>()
const contentField = ref<HTMLTextAreaElement>()
const picker = ref<HTMLInputElement>()
const editButton = ref<HTMLButtonElement>()
const entry = computed(() => props.detail.myEntry)
const format = computed(() => props.detail.contest.format)
const withImage = computed(() => format.value === 'IMAGE' || format.value === 'MIXED')
const editing = ref(!entry.value)
const title = ref('')
const content = ref('')
const imageUrl = ref('')
const localPreview = ref('')
const preview = computed(() => localPreview.value || imageUrl.value)
const previewFailed = ref(false)
const retryFile = shallowRef<File>()
const uploading = ref('')
const imageError = ref('')
const attempted = ref(false)
let upload: AbortController | undefined
let version = 0

// 改稿始终提交开始编辑时的版本，不能用迟到的详情覆盖草稿或绕过版本校验。
const scope = () => JSON.stringify([getAuthContextVersion(), !!auth.accessToken, auth.account?.oId, props.detail.contest.id])
const owner = scope()
const available = computed(() => auth.isLoggedIn && scope() === owner &&
  props.detail.contest.phase === 'SUBMIT' && format.value !== 'OPTION')
const changed = computed(() => !entry.value || title.value.trim() !== entry.value.title ||
  content.value.trim() !== entry.value.content || imageUrl.value !== entry.value.imageUrl)
const missingTitle = computed(() => attempted.value && !title.value.trim())
const missingContent = computed(() => attempted.value && format.value !== 'IMAGE' && !content.value.trim())
const missingImage = computed(() => attempted.value && withImage.value && !uploading.value && !imageUrl.value)

function releasePreview() {
  if (localPreview.value) URL.revokeObjectURL(localPreview.value)
  localPreview.value = ''
}

function clearImage() {
  upload?.abort()
  upload = undefined
  releasePreview()
  retryFile.value = undefined
  imageUrl.value = imageError.value = uploading.value = ''
  previewFailed.value = false
}

function changeMode(open: boolean, draft?: ContestEntryInput) {
  clearImage()
  attempted.value = false
  const source = open ? draft ?? entry.value : null
  title.value = source?.title ?? ''
  content.value = source?.content ?? ''
  imageUrl.value = source?.imageUrl ?? ''
  version = open ? entry.value?.version ?? 0 : 0
  editing.value = open
  nextTick(() => (open ? titleField : editButton).value?.focus())
}

function selectFile() {
  const file = picker.value?.files?.[0]
  if (picker.value) picker.value.value = ''
  if (file) void uploadImage(file)
}

function failedPreview(event: Event) {
  if ((event.currentTarget as HTMLImageElement).getAttribute('src') === preview.value) previewFailed.value = true
}

async function uploadImage(file: File) {
  if (!available.value || props.disabled || !withImage.value || scope() !== owner) return
  clearImage()
  const task = new AbortController()
  upload = task
  const current = () => !task.signal.aborted && scope() === owner
  uploading.value = '正在检查图片…'
  try {
    const image = await validateEditorFile(file, task.signal, true)
    if (!current()) return
    retryFile.value = image
    localPreview.value = URL.createObjectURL(image)
    uploading.value = '正在上传图片…'
    const [result] = await uploadV3Files([image], task.signal, percent => {
      if (current()) uploading.value = percent === null ? '正在上传图片…' : percent === 100 ? '正在处理图片…' : `正在上传 ${percent}%`
    })
    if (!current()) return
    if (!result?.url) {
      imageError.value = result?.maxBytes ? `图片不能超过 ${formatUploadLimit(result.maxBytes)}，请压缩后重新选择。` :
        result?.failureMessage || '图片上传失败，请重试。'
      return
    }
    imageUrl.value = canonicalContestImage(result.url)
    retryFile.value = undefined
    releasePreview()
    previewFailed.value = false
  } catch {
    if (current()) imageError.value = retryFile.value ? '未能获取有效的站内图片地址，请重试上传。' : '请选择有效的 JPG、PNG、GIF 或 WebP 图片。'
  } finally {
    if (upload === task) {
      uploading.value = ''
      upload = undefined
    }
  }
}

function submit() {
  if (!available.value || props.disabled || uploading.value || !changed.value || scope() !== owner) return
  attempted.value = true
  if (missingTitle.value) return titleField.value?.focus()
  if (missingImage.value) return picker.value?.focus()
  if (missingContent.value) return contentField.value?.focus()
  emit('submit', { title: title.value.trim(), content: content.value.trim(), imageUrl: imageUrl.value, version })
}

watch(available, ready => { if (!ready) changeMode(false) }, { flush: 'sync' })
onBeforeUnmount(clearImage)
</script>

<template>
  <div v-if="available && !editing && entry" class="entry-summary">
    <img v-if="entry.imageUrl" :src="entry.imageUrl" alt="" referrerpolicy="no-referrer" />
    <div>
      <strong>{{ entry.title }}</strong>
      <p v-if="entry.content">{{ entry.content }}</p>
    </div>
    <button ref="editButton" type="button" :disabled="disabled" @click="changeMode(true)">修改投稿</button>
    <button v-if="draft" type="button" :disabled="disabled" @click="changeMode(true, draft)">用草稿继续编辑</button>
  </div>
  <form v-else-if="available && editing" class="entry-form" aria-label="作品投稿" method="post" novalidate @submit.prevent="submit">
    <p class="entry-note">每人限投一件。请去掉署名、水印和联系方式。<template v-if="detail.showcase">审核通过后会在开票前匿名展示，</template>揭榜后会展示作者。</p>
    <div class="entry-field">
      <div class="field-head">
        <label :for="uid + '-title'">作品名称</label>
        <span>{{ title.length }} / 80</span>
      </div>
      <input :id="uid + '-title'" ref="titleField" v-model="title" type="text" name="title" required maxlength="80"
        placeholder="给作品起个名字" :disabled="disabled" :aria-invalid="missingTitle"
        :aria-describedby="missingTitle ? uid + '-title-error' : undefined" />
      <p v-if="missingTitle" :id="uid + '-title-error'" role="alert">请填写作品名称。</p>
    </div>
    <div v-if="withImage" class="entry-field">
      <div class="field-head">
        <label :for="uid + '-file'">作品图片</label>
        <span role="status">{{ uploading || (imageUrl ? '已上传' : '') }}</span>
      </div>
      <div class="entry-uploader">
        <div v-if="preview" class="entry-proof">
          <img v-if="!previewFailed" :key="preview" :src="preview" alt="作品预览" referrerpolicy="no-referrer"
            @error="failedPreview" />
          <button v-else type="button" :disabled="disabled" @click="previewFailed = false">预览失败，重新加载</button>
        </div>
        <div class="entry-actions">
          <input :id="uid + '-file'" ref="picker" type="file" name="file" :accept="imageUploadAccept"
            :disabled="disabled" :aria-required="!imageUrl" :aria-invalid="missingImage || !!imageError"
            :aria-describedby="uid + '-image-help' + (missingImage || imageError ? ' ' + uid + '-image-error' : '')"
            @change="selectFile" />
          <label :for="uid + '-file'" class="file-trigger">
            <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
            </svg>
            {{ preview ? '更换图片' : '选择图片' }}
          </label>
          <button v-if="retryFile && imageError" type="button" :disabled="disabled" @click="uploadImage(retryFile)">重试上传</button>
          <button v-if="preview || uploading" type="button" :disabled="disabled" @click="clearImage">移除图片</button>
        </div>
        <span :id="uid + '-image-help'">选图后自动上传至站内图床，支持 JPG、PNG、GIF 和 WebP。</span>
      </div>
      <p v-if="imageError || missingImage" :id="uid + '-image-error'" role="alert">{{ imageError || '请先上传作品图片。' }}</p>
    </div>
    <div class="entry-field">
      <div class="field-head">
        <label :for="uid + '-content'">{{ format === 'IMAGE' ? '作品介绍（可选）' : '作品正文' }}</label>
        <span>{{ content.length }} / 12000</span>
      </div>
      <textarea :id="uid + '-content'" ref="contentField" v-model="content" name="content" maxlength="12000"
        :rows="format === 'IMAGE' ? 3 : 8" :required="format !== 'IMAGE'" :disabled="disabled"
        :aria-invalid="missingContent" :aria-describedby="missingContent ? uid + '-content-error' : undefined"
        :placeholder="format === 'IMAGE' ? '介绍作品的创作思路' : '填写纯文本正文'" />
      <p v-if="missingContent" :id="uid + '-content-error'" role="alert">请填写作品正文。</p>
    </div>
    <div class="entry-actions">
      <button type="submit" :disabled="disabled || !!uploading || !changed">{{ entry ? '保存并重新送审' : '提交审核' }}</button>
      <button v-if="entry" type="button" :disabled="disabled" @click="changeMode(false)">取消修改</button>
      <span v-if="entry">修改后需要重新审核。</span>
    </div>
  </form>
</template>

<style scoped>
.entry-form, .entry-field, .entry-uploader { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.entry-form { gap: 18px; }
.entry-note, .entry-uploader span, .entry-actions span, .entry-summary p, .field-head span { color: var(--fp-muted); font-size: 13px; }
p { margin: 0; line-height: 1.7; }
p[role="alert"] { color: var(--fp-danger-ink); }
.entry-summary, .entry-actions, .field-head { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.entry-summary > div { flex: 1 1 14em; min-width: 0; overflow-wrap: anywhere; }
.entry-summary p { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.entry-summary img { width: 60px; height: 60px; object-fit: contain; border-radius: 8px; background: var(--fp-hover); }
.field-head { justify-content: space-between; }
.field-head label, strong { font-weight: 600; color: var(--fp-title); }
.field-head span { font-variant-numeric: tabular-nums; }
input[type="text"], textarea {
  width: 100%; border-radius: 10px; border: 1px solid var(--fp-border-strong); padding: 11px 13px;
  background: var(--fp-card); color: var(--fp-title); line-height: 1.65;
}
textarea { resize: vertical; }
.entry-field :is(input[type="text"], textarea):is(:user-invalid, [aria-invalid="true"]) {
  border-color: var(--fp-danger-ink) !important;
}
.entry-uploader {
  justify-items: center; border: 1px dashed var(--fp-border-strong); border-radius: 12px;
  padding: 18px; background: var(--fp-hover); text-align: center;
}
.entry-uploader .entry-actions { justify-content: center; }
.entry-proof { display: grid; place-items: center; width: 100%; }
.entry-proof img { max-width: 100%; max-height: 260px; object-fit: contain; border-radius: 8px; }
input[type="file"] { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
button, .file-trigger {
  display: inline-flex; gap: 7px; align-items: center; justify-content: center;
  border: 1px solid var(--fp-border-strong); border-radius: 9px; padding: 8px 15px; min-height: 40px;
  color: var(--fp-title); background: var(--fp-card); cursor: pointer; font-weight: 500;
}
button:enabled:hover, input:enabled + .file-trigger:hover { border-color: var(--contest-accent); background: var(--contest-tint); }
button[type="submit"] { color: white; background: var(--contest-accent); border-color: transparent; padding-inline: 22px; }
button[type="submit"]:enabled:hover { background: color-mix(in srgb, var(--contest-accent) 90%, black); }
button:disabled, input:disabled + .file-trigger { opacity: .55; cursor: not-allowed; }
button:focus-visible, input[type="text"]:focus, textarea:focus, input[type="file"]:focus-visible + .file-trigger {
  outline: 2px solid var(--contest-accent); outline-offset: 2px;
}
@media (pointer: coarse), (max-width: 600px) {
  button, .file-trigger { min-height: 48px; }
  input, textarea { font-size: 16px !important; }
}
</style>
