<script setup>
import { ref, computed } from 'vue'
import SalesDbPanel from './components/SalesDbPanel.vue'
import ExcelUpload from './components/ExcelUpload.vue'
import ColumnMapping from './components/ColumnMapping.vue'
import DataPreview from './components/DataPreview.vue'
import { STANDARD_COLUMNS } from './constants/standardColumns'
import { buildAutoMapping } from './config/channelMappings'
import { readExcelFile } from './utils/excelReader'
import { transformRows } from './utils/dataTransformer'
import { downloadStandardExcel } from './utils/excelExporter'

const uploadedFiles = ref([])
const standardRows = ref([])
const loading = ref(false)
const error = ref('')

let idCounter = 0

async function onFilesSelected(fileList) {
  loading.value = true
  error.value = ''
  try {
    for (const file of fileList) {
      const { fileName, headers, rows } = await readExcelFile(file)
      const channel = guessChannel(fileName)
      const mapping = buildAutoMapping(channel, headers)
      uploadedFiles.value.push({
        id: ++idCounter,
        fileName,
        headers,
        rows,
        channel,
        mapping,
      })
    }
    standardRows.value = []
  } catch (e) {
    error.value = `파일 읽기 실패: ${e.message}`
  } finally {
    loading.value = false
  }
}

function guessChannel(name) {
  const n = name.toLowerCase()
  if (n.includes('쿠팡') || n.includes('coupang')) return '쿠팡'
  if (n.includes('네이버') || n.includes('naver') || n.includes('스마트스토어')) return '네이버'
  if (n.includes('자사') || n.includes('몰') || n.includes('shop')) return '자사몰'
  return '쿠팡'
}

function updateFile(updated) {
  const i = uploadedFiles.value.findIndex((f) => f.id === updated.id)
  if (i >= 0) uploadedFiles.value[i] = updated
}

function reapplyAuto(fileId) {
  const f = uploadedFiles.value.find((x) => x.id === fileId)
  if (!f) return
  updateFile({ ...f, mapping: buildAutoMapping(f.channel, f.headers) })
}

function removeFile(id) {
  uploadedFiles.value = uploadedFiles.value.filter((f) => f.id !== id)
  standardRows.value = []
}

function convertAll() {
  if (!uploadedFiles.value.length) {
    error.value = '업로드된 파일이 없습니다.'
    return
  }
  error.value = ''
  const merged = []
  for (const f of uploadedFiles.value) {
    const rows = transformRows({
      channel: f.channel,
      mapping: f.mapping,
      rows: f.rows,
      fileName: f.fileName,
    })
    merged.push(...rows)
  }
  standardRows.value = merged
}

function downloadExcel() {
  if (!standardRows.value.length) {
    error.value = '다운로드할 데이터가 없습니다. 먼저 변환을 실행하세요.'
    return
  }
  const date = new Date().toISOString().slice(0, 10)
  downloadStandardExcel(standardRows.value, `통합_주문데이터_${date}.xlsx`)
}

const canConvert = computed(() => uploadedFiles.value.length > 0 && !loading.value)
const canDownload = computed(() => standardRows.value.length > 0)

/** 채널 주문 엑셀 통합 섹션 (일시 숨김) */
const showChannelOrderMerge = false
</script>

<template>
  <header>
    <h1>에쎄르 영업팀</h1>
  </header>

  <SalesDbPanel />

  <template v-if="showChannelOrderMerge">
  <hr class="section-divider" />

  <h2 class="section-heading">채널 주문 엑셀 통합</h2>

  <section class="card">
    <h2 class="card-title"><span class="step-badge">1</span> 엑셀 업로드</h2>
    <ExcelUpload @files-selected="onFilesSelected" />
    <p v-if="loading" class="standard-ref">파일 읽는 중…</p>
    <p v-if="error" class="error-msg">{{ error }}</p>
  </section>

  <section v-if="uploadedFiles.length" class="card">
    <h2 class="card-title"><span class="step-badge">2</span> 채널별 컬럼 매핑</h2>
    <p class="standard-ref">채널을 선택하고 원본 헤더와 표준 컬럼을 연결하세요. 「자동 매핑」으로 프리셋을 적용할 수 있습니다.</p>
    <ul class="file-list">
      <template v-for="file in uploadedFiles" :key="file.id">
        <ColumnMapping
          :file="file"
          @update:file="updateFile"
          @reapply-auto="reapplyAuto"
          @remove="removeFile"
        />
      </template>
    </ul>
    <div class="actions">
      <button type="button" class="btn btn-primary" :disabled="!canConvert" @click="convertAll">
        표준 데이터로 변환
      </button>
    </div>
  </section>

  <section class="card">
    <h2 class="card-title"><span class="step-badge">3</span> 미리보기 &amp; 통합 다운로드</h2>
    <DataPreview :rows="standardRows" />
    <div class="actions">
      <button type="button" class="btn btn-success" :disabled="!canDownload" @click="downloadExcel">
        통합 엑셀 다운로드
      </button>
    </div>
  </section>

  <section class="card standard-ref">
    <h2 class="card-title">표준 컬럼 정의</h2>
    <div class="table-wrap" style="max-height: 280px">
      <table>
        <thead>
          <tr>
            <th>컬럼</th>
            <th>설명</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="col in STANDARD_COLUMNS" :key="col.key">
            <td>{{ col.label }}</td>
            <td>{{ col.description }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
  </template>
</template>

<style scoped>
.error-msg {
  color: var(--danger);
  margin-top: 12px;
  font-size: 0.875rem;
}
</style>
