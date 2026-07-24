<script setup>
import { computed } from 'vue'
import { Bar } from 'vue-chartjs'
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  BarElement,
  CategoryScale,
  LinearScale,
} from 'chart.js'
import {
  aggregateByYear,
  aggregateByMonth,
  aggregateByWeekday,
  aggregateDetailsByChannel,
  aggregateDetailsByProductOption,
  summarizeKpis,
  getMetricValue,
} from '../utils/salesAggregation.js'
import { parseSalesDate } from '../utils/dateParse.js'
import { CHART_METRICS, formatChartValue } from '../constants/chartMetrics.js'

ChartJS.register(Title, Tooltip, Legend, BarElement, CategoryScale, LinearScale)

const props = defineProps({
  records: { type: Array, default: () => [] },
  filterYear: { type: String, default: '' },
  metric: { type: String, default: 'revenue' },
  dailyRecords: { type: Array, default: () => [] },
})

const metricMeta = computed(() => CHART_METRICS[props.metric] || CHART_METRICS.revenue)
const metricLabel = computed(() => metricMeta.value.label)

const yearData = computed(() => aggregateByYear(props.records))
const monthData = computed(() => aggregateByMonth(props.records, props.filterYear))
const weekdayData = computed(() => aggregateByWeekday(props.records))
const kpiSummary = computed(() => summarizeKpis(props.records))

const kpiCards = computed(() => [
  { key: 'revenue', label: '매출', value: kpiSummary.value.revenue },
  { key: 'margin', label: '마진', value: kpiSummary.value.margin },
  { key: 'marginRate', label: '마진율', value: kpiSummary.value.marginRate },
  { key: 'totalCost', label: '총 원가', value: kpiSummary.value.totalCost },
  { key: 'revenuePerCost', label: '매출/원가', value: kpiSummary.value.revenuePerCost },
  { key: 'aov', label: '객단가', value: kpiSummary.value.aov },
  { key: 'quantity', label: '수량', value: kpiSummary.value.quantity },
])

function formatValue(n) {
  return formatChartValue(props.metric, n)
}

function formatKpi(key, n) {
  return formatChartValue(key, n)
}

function metricFromBucket(item) {
  return item[props.metric] ?? getMetricValue(item, props.metric) ?? 0
}

function buildChartConfig(items) {
  const meta = metricMeta.value
  const source = items.length ? items : [{ label: '-', [props.metric]: 0 }]
  return {
    data: {
      labels: source.map((x) => x.label),
      datasets: [
        {
          label: meta.label,
          data: source.map((x) => metricFromBucket(x)),
          backgroundColor: meta.color,
          borderRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `${meta.label}: ${formatValue(ctx.raw)}`,
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: (v) => formatValue(v),
          },
        },
      },
    },
  }
}

function buildBarChart(items, color, label, { horizontal = false, topN = null } = {}) {
  const sorted = [...items].sort((a, b) => b.value - a.value)
  let source = topN ? sorted.slice(0, topN) : sorted
  if (!source.length) source = [{ label: '데이터 없음', value: 0 }]

  const baseOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (ctx) => `${label}: ${formatValue(ctx.raw)}`,
        },
      },
    },
  }

  if (horizontal) {
    return {
      data: {
        labels: source.map((x) => x.label),
        datasets: [
          {
            label,
            data: source.map((x) => x.value ?? 0),
            backgroundColor: color,
            borderRadius: 6,
          },
        ],
      },
      options: {
        ...baseOptions,
        indexAxis: 'y',
        scales: {
          x: {
            beginAtZero: true,
            ticks: { callback: (v) => formatValue(v) },
          },
          y: {
            ticks: { autoSkip: false, font: { size: 11 } },
          },
        },
      },
    }
  }

  return {
    data: {
      labels: source.map((x) => x.label),
      datasets: [
        {
          label,
          data: source.map((x) => x.value ?? 0),
          backgroundColor: color,
          borderRadius: 6,
        },
      ],
    },
    options: {
      ...baseOptions,
      scales: {
        y: {
          beginAtZero: true,
          ticks: { callback: (v) => formatValue(v) },
        },
      },
    },
  }
}

const yearChart = computed(() => buildChartConfig(yearData.value))
const monthChart = computed(() => buildChartConfig(monthData.value))
const weekdayChart = computed(() => buildChartConfig(weekdayData.value))

const dailyChartItems = computed(() =>
  [...props.dailyRecords]
    .map((r) => {
      const p = parseSalesDate(r.date)
      return {
        label: r.date || '-',
        value: metricFromBucket(r),
        sortTime: p ? p.date.getTime() : 0,
      }
    })
    .sort((a, b) => a.sortTime - b.sortTime),
)

const channelChartItems = computed(() =>
  aggregateDetailsByChannel(props.records).map((x) => ({
    label: x.label,
    value: metricFromBucket(x),
  })),
)

const productOptionChartItems = computed(() =>
  aggregateDetailsByProductOption(props.records).map((x) => ({
    label: x.label,
    value: metricFromBucket(x),
  })),
)

const dailyChart = computed(() =>
  buildBarChart(dailyChartItems.value, metricMeta.value.color, `일별 ${metricLabel.value}`),
)

const channelChart = computed(() =>
  buildBarChart(channelChartItems.value, 'rgba(14, 116, 144, 0.75)', `판매처별 ${metricLabel.value}`, {
    horizontal: true,
    topN: 20,
  }),
)

const PRODUCT_OPTION_TOP_N = 12

const productOptionChart = computed(() =>
  buildBarChart(
    productOptionChartItems.value,
    'rgba(16, 185, 129, 0.75)',
    `상품·옵션별 ${metricLabel.value}`,
    { horizontal: true, topN: PRODUCT_OPTION_TOP_N },
  ),
)

const channelChartHeight = computed(() => {
  const count = Math.min(channelChartItems.value.length, 20)
  return Math.min(480, Math.max(280, count * 24))
})

const productChartHeight = computed(() => {
  const count = Math.min(productOptionChartItems.value.length, PRODUCT_OPTION_TOP_N)
  return Math.min(320, Math.max(220, count * 22))
})

const hasData = computed(() => props.records.length > 0 || props.dailyRecords.length > 0)
</script>

<template>
  <div v-if="!hasData" class="empty chart-empty">차트에 표시할 상세 거래 데이터가 없습니다.</div>
  <div v-else>
    <p v-if="metricMeta.hint" class="metric-hint">선택 지표: {{ metricMeta.hint }}</p>

    <div class="kpi-grid">
      <div
        v-for="card in kpiCards"
        :key="card.key"
        class="kpi-card"
        :class="{ active: metric === card.key }"
      >
        <span class="kpi-label">{{ card.label }}</span>
        <strong class="kpi-value">{{ formatKpi(card.key, card.value) }}</strong>
      </div>
    </div>

    <div class="chart-grid">
      <div class="chart-card">
        <h3 class="chart-title">년도별 {{ metricLabel }}</h3>
        <div class="chart-canvas">
          <Bar :data="yearChart.data" :options="yearChart.options" />
        </div>
      </div>
      <div class="chart-card">
        <h3 class="chart-title">
          월별 {{ metricLabel }}
          <span v-if="filterYear" class="chart-sub">({{ filterYear }}년)</span>
        </h3>
        <div class="chart-canvas">
          <Bar :data="monthChart.data" :options="monthChart.options" />
        </div>
      </div>
      <div class="chart-card chart-card-wide">
        <h3 class="chart-title">요일별 {{ metricLabel }}</h3>
        <div class="chart-canvas">
          <Bar :data="weekdayChart.data" :options="weekdayChart.options" />
        </div>
      </div>

      <div class="chart-card chart-card-wide">
        <h3 class="chart-title">일별 {{ metricLabel }}</h3>
        <div class="chart-canvas chart-canvas-wide">
          <Bar :data="dailyChart.data" :options="dailyChart.options" />
        </div>
      </div>

      <div class="chart-card chart-card-wide chart-card-large">
        <h3 class="chart-title">판매처별 {{ metricLabel }}</h3>
        <div class="chart-canvas chart-canvas-dynamic" :style="{ height: `${channelChartHeight}px` }">
          <Bar :data="channelChart.data" :options="channelChart.options" />
        </div>
      </div>

      <div class="chart-card chart-card-wide">
        <h3 class="chart-title">
          상품·옵션별 {{ metricLabel }}
          <span class="chart-sub">(상위 {{ PRODUCT_OPTION_TOP_N }}개)</span>
        </h3>
        <div class="chart-canvas chart-canvas-product" :style="{ height: `${productChartHeight}px` }">
          <Bar :data="productOptionChart.data" :options="productOptionChart.options" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.metric-hint {
  margin: 0 0 12px;
  font-size: 0.8rem;
  color: var(--muted);
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.kpi-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  background: var(--surface);
}

.kpi-card.active {
  border-color: var(--primary);
  background: #eff6ff;
}

.kpi-label {
  display: block;
  font-size: 0.75rem;
  color: var(--muted);
  margin-bottom: 4px;
}

.kpi-value {
  font-size: 1rem;
  font-variant-numeric: tabular-nums;
}

.chart-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 16px;
}

.chart-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px;
  background: #fafbfc;
}

.chart-card-wide {
  grid-column: 1 / -1;
}

.chart-card-large {
  padding: 16px;
}

.chart-title {
  margin: 0 0 8px;
  font-size: 0.875rem;
  font-weight: 600;
}

.chart-sub {
  font-weight: 400;
  color: var(--muted);
  font-size: 0.8rem;
}

.chart-canvas {
  height: 220px;
  position: relative;
}

.chart-canvas-wide {
  height: 280px;
}

.chart-canvas-dynamic {
  min-height: 280px;
  max-height: 480px;
  position: relative;
  width: 100%;
}

.chart-canvas-product {
  min-height: 220px;
  max-height: 320px;
  position: relative;
  width: 100%;
}

.chart-canvas :deep(canvas) {
  max-width: 100%;
}

.chart-empty {
  padding: 24px;
}
</style>
