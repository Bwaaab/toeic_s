let studyTimeChartInstance = null;
let mockScoreChartInstance = null;

function getLastNDates(n) {
  const dates = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${day}`);
  }
  return dates;
}

const CHART_TICK_COLOR = '#94A3B8';
const CHART_GRID_COLOR = 'rgba(148, 163, 184, 0.12)';
const CHART_LEGEND_COLOR = '#E2E8F0';

export function renderStudyTimeChart(members, dailyLogs) {
  const canvas = document.getElementById('studyTimeChart');
  if (!canvas || typeof window.Chart === 'undefined') return;

  if (studyTimeChartInstance) {
    studyTimeChartInstance.destroy();
  }

  const dates = getLastNDates(7);
  const labels = dates.map((d) => d.slice(5).replace('-', '/'));

  const datasets = members.map((member) => {
    const data = dates.map((dateStr) => {
      const log = dailyLogs.find(
        (l) => l.member_id === member.member_id && l.date === dateStr
      );
      return log ? Number((log.study_minutes / 60).toFixed(1)) : 0;
    });
    return {
      label: member.name,
      data,
      backgroundColor: member.color || '#38BDF8',
      borderColor: '#0B1120',
      borderWidth: 1.5,
      borderRadius: 2,
      maxBarThickness: 26,
    };
  });

  studyTimeChartInstance = new window.Chart(canvas, {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: CHART_LEGEND_COLOR,
            usePointStyle: true,
            pointStyle: 'rect',
            boxWidth: 10,
          },
        },
        tooltip: {
          backgroundColor: '#0F172A',
          borderColor: '#475569',
          borderWidth: 1,
          titleColor: '#FACC15',
          bodyColor: '#F8FAFC',
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}시간`,
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            color: CHART_TICK_COLOR,
            callback: (val) => `${val}h`,
          },
          grid: { color: CHART_GRID_COLOR },
        },
        x: {
          ticks: { color: CHART_TICK_COLOR },
          grid: { display: false },
        },
      },
    },
  });
}

export function renderMockScoreChart(members, mockExams) {
  const canvas = document.getElementById('mockScoreChart');
  if (!canvas || typeof window.Chart === 'undefined') return;

  if (mockScoreChartInstance) {
    mockScoreChartInstance.destroy();
  }

  const allDates = Array.from(
    new Set(mockExams.map((e) => e.date).filter(Boolean))
  ).sort();

  const labels = allDates.length
    ? allDates.map((d) => d.slice(5).replace('-', '/'))
    : ['기록 없음'];

  const datasets = members.map((member) => {
    const memberExams = mockExams.filter((e) => e.member_id === member.member_id);
    const data = allDates.map((dateStr) => {
      const sameDay = memberExams.filter((e) => e.date === dateStr);
      if (!sameDay.length) return null;
      return sameDay[sameDay.length - 1].total_score;
    });

    return {
      label: member.name,
      data: allDates.length ? data : [null],
      borderColor: member.color || '#38BDF8',
      backgroundColor: member.color || '#38BDF8',
      tension: 0.2,
      spanGaps: true,
      pointStyle: 'rect',
      pointRadius: 5,
      pointHoverRadius: 7,
      borderWidth: 2.5,
      fill: false,
    };
  });

  mockScoreChartInstance = new window.Chart(canvas, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: CHART_LEGEND_COLOR,
            usePointStyle: true,
            pointStyle: 'rect',
            boxWidth: 10,
          },
        },
        tooltip: {
          backgroundColor: '#0F172A',
          borderColor: '#475569',
          borderWidth: 1,
          titleColor: '#FACC15',
          bodyColor: '#F8FAFC',
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}점`,
          },
        },
      },
      scales: {
        y: {
          suggestedMin: 500,
          suggestedMax: 990,
          ticks: {
            color: CHART_TICK_COLOR,
            stepSize: 100,
            callback: (val) => `${val}점`,
          },
          grid: { color: CHART_GRID_COLOR },
        },
        x: {
          ticks: { color: CHART_TICK_COLOR },
          grid: { display: false },
        },
      },
    },
  });
}
