(function () {
  'use strict';

  var runtime = window.FanControlPluginHost;
  if (!runtime || runtime.version !== 1 || !runtime.React || !runtime.ui) {
    throw new Error('FanControlPluginHost v1 is required');
  }

  var React = runtime.React;
  var h = React.createElement;

  var SVG_W = 460;
  var SVG_H = 220;
  var PAD_L = 46;
  var PAD_R = 16;
  var PAD_T = 18;
  var PAD_B = 30;
  var TEMP_MIN = 35;
  var TEMP_MAX = 100;

  var COPY = {
    'zh-CN': {
      subtitle: 'HP OMEN WMI 双风扇曲线、定速接管与硬件状态中心',
      liveMode: 'OMEN WMI 实机控制',
      previewMode: '模拟预览模式',
      dryRunTag: '空跑不写硬件',
      previewBanner: '当前设备未检测到 HP OMEN SwFanControl WMI 或开启了模拟模式：界面、曲线与指令日志均实时可交互，不会写入真实 BIOS 寄存器。',
      dryRunBanner: '当前已启用安全空跑模式：所有调速帧仅在指令日志中记录，不实际写入硬件。',
      restoreAuto: '恢复 BIOS 自动',
      refresh: '刷新',
      logs: '日志',
      tabs: {
        overview: '概览与定速',
        curves: '双风扇曲线',
        diagnostics: '硬件探测与诊断',
      },
      kpi: {
        cpuTemp: 'CPU 温度',
        gpuTemp: 'GPU 温度',
        cpuFan: 'CPU 风扇',
        gpuFan: 'GPU 风扇',
        estimated: 'Level 估算',
      },
      modeTitle: '散热模式',
      modes: {
        quiet: { name: '安静', desc: '低噪声巡航，限制风扇升速斜率' },
        balanced: { name: '均衡', desc: '日常与轻负载自动平衡温控' },
        performance: { name: '性能狂暴', desc: '优先散热冗余与高频功耗释放' },
        master: { name: '自定义接管', desc: '由 FanControl 按曲线或定速接管风扇' },
      },
      quickTitle: '快捷控制与接管策略',
      maxFanTitle: '一键强冷 (Max Fan)',
      maxFanDesc: '全速散热排风（退出或恢复自动时自动解除）',
      strategyTitle: '风扇控制权',
      strategies: {
        'bios-auto': 'BIOS 自动调度',
        curve: '自定义温控曲线',
        manual: '固定 RPM 定速',
      },
      manualTitle: '双风扇手动定速',
      linkFans: 'CPU / GPU 联动调速',
      cpuFanLabel: 'CPU 目标转速',
      gpuFanLabel: 'GPU 目标转速',
      applyManual: '应用手动转速',
      curveCpu: 'CPU 风扇曲线',
      curveGpu: 'GPU 风扇曲线',
      activeTag: '曲线接管中',
      standbyTag: '已保存（切换至自定义接管后生效）',
      addPoint: '添加控制点',
      removePoint: '删除末点',
      responseTime: '升温响应时间',
      loweringDelay: '降温延迟',
      highTempProtect: '92°C 过温满速保护',
      highTempDesc: '任一核心超过 92°C 时立即全速运行以确保散热安全',
      applyCurve: '保存并应用曲线',
      reset: '重置',
      presets: { quiet: '安静', balanced: '均衡', aggressive: '激进' },
      probeTitle: 'OMEN WMI 硬件能力探测',
      safetyTitle: '安全保护与运行策略',
      traceTitle: '最近 BIOS / WMI 指令追踪',
      copyDiag: '复制诊断 JSON',
      copiedDiag: '已复制诊断信息',
      emptyLogs: '尚未执行写指令或侧车调试日志为空',
      sidecarLogsTitle: '侧车进程日志',
      seconds: '秒',
      enabled: '已开启',
      disabled: '未开启',
      yes: '支持',
      no: '否',
      probe: {
        category: 'WMI 探测状态',
        swFanControl: 'SwFanControl 能力',
        thermalPolicy: '热策略版本',
        adapterWatts: '电源适配器',
        fanCount: '风扇数量',
        safeRange: '安全转速范围',
      },
      safetyLabels: {
        restoreBiosOnExit: '退出或休眠时自动恢复 BIOS 控制',
        dryRunWrites: '安全空跑模式（仅记录指令，不写入硬件）',
        simulationMode: '强制模拟预览模式',
      },
      traceCols: {
        op: '操作',
        cmd: '指令码',
        payload: '数据帧',
        status: '状态',
      },
    },
    'en-US': {
      subtitle: 'HP OMEN WMI Dual-Fan Curves, Manual Override & Telemetry',
      liveMode: 'OMEN WMI Live',
      previewMode: 'Preview Simulation',
      dryRunTag: 'Dry-Run Safe Mode',
      previewBanner: 'OMEN SwFanControl WMI is unavailable or simulation is enabled: all UI and curve controls run in live simulation without writing BIOS registers.',
      dryRunBanner: 'Dry-run mode is enabled: write frames are traced in the log without hardware writes.',
      restoreAuto: 'Restore BIOS Auto',
      refresh: 'Refresh',
      logs: 'Logs',
      tabs: {
        overview: 'Overview & Manual',
        curves: 'Fan Curves',
        diagnostics: 'WMI & Diagnostics',
      },
      kpi: {
        cpuTemp: 'CPU Temp',
        gpuTemp: 'GPU Temp',
        cpuFan: 'CPU Fan',
        gpuFan: 'GPU Fan',
        estimated: 'Estimated RPM',
      },
      modeTitle: 'Thermal Mode',
      modes: {
        quiet: { name: 'Quiet', desc: 'Low acoustic profile' },
        balanced: { name: 'Balanced', desc: 'Default thermal balance' },
        performance: { name: 'Performance', desc: 'High power & cooling headroom' },
        master: { name: 'Custom Master', desc: 'Curve or manual override via FanControl' },
      },
      quickTitle: 'Quick Controls & Strategy',
      maxFanTitle: 'Max Fan Boost',
      maxFanDesc: 'Maximum fan speed override',
      strategyTitle: 'Control Strategy',
      strategies: {
        'bios-auto': 'BIOS Auto',
        curve: 'Custom Curves',
        manual: 'Manual RPM',
      },
      manualTitle: 'Dual-Fan Manual Target',
      linkFans: 'Link CPU & GPU',
      cpuFanLabel: 'CPU Target RPM',
      gpuFanLabel: 'GPU Target RPM',
      applyManual: 'Apply Manual Speed',
      curveCpu: 'CPU Fan Curve',
      curveGpu: 'GPU Fan Curve',
      activeTag: 'Active',
      standbyTag: 'Saved (switch to Custom Master to activate)',
      addPoint: 'Add Point',
      removePoint: 'Remove Point',
      responseTime: 'Ramp-up Response',
      loweringDelay: 'Cooldown Delay',
      highTempProtect: '92°C Emergency Full Speed',
      highTempDesc: 'Immediately boost to max RPM if temperature reaches 92°C',
      applyCurve: 'Save & Apply',
      reset: 'Reset',
      presets: { quiet: 'Quiet', balanced: 'Balanced', aggressive: 'Aggressive' },
      probeTitle: 'OMEN WMI Capability Probe',
      safetyTitle: 'Safety & Runtime Guards',
      traceTitle: 'Recent BIOS / WMI Command Trace',
      copyDiag: 'Copy Diagnostics JSON',
      copiedDiag: 'Diagnostics JSON copied',
      emptyLogs: 'No command traces yet',
      sidecarLogsTitle: 'Sidecar Logs',
      seconds: 's',
      enabled: 'On',
      disabled: 'Off',
      yes: 'Yes',
      no: 'No',
      probe: {
        category: 'WMI Category',
        swFanControl: 'SwFanControl',
        thermalPolicy: 'Thermal Policy',
        adapterWatts: 'Adapter Watts',
        fanCount: 'Fan Count',
        safeRange: 'Safe RPM Range',
      },
      safetyLabels: {
        restoreBiosOnExit: 'Restore BIOS Auto on Stop/Suspend',
        dryRunWrites: 'Dry-Run Mode (Trace without WMI writes)',
        simulationMode: 'Force Preview Simulation Mode',
      },
      traceCols: {
        op: 'Op',
        cmd: 'Cmd',
        payload: 'Payload',
        status: 'Status',
      },
    },
    'ja-JP': {
      subtitle: 'HP OMEN WMI デュアルファン曲線・手動制御・ハードウェア状態センター',
      liveMode: 'OMEN WMI 実機制御',
      previewMode: 'プレビュー模擬モード',
      dryRunTag: 'ドライラン（書き込みなし）',
      previewBanner: 'この端末で OMEN SwFanControl WMI が未検出、または模擬モードが有効です。UI と曲線制御は模擬動作し、BIOS レジスタへは書き込みません。',
      dryRunBanner: 'ドライラン保護が有効です：制御コマンドはログ記録のみ行い、実機書き込みは行いません。',
      restoreAuto: 'BIOS 自動に戻す',
      refresh: '更新',
      logs: 'ログ',
      tabs: {
        overview: '概要と固定回転',
        curves: 'ファン曲線',
        diagnostics: 'WMI 診断と保護',
      },
      kpi: {
        cpuTemp: 'CPU 温度',
        gpuTemp: 'GPU 温度',
        cpuFan: 'CPU ファン',
        gpuFan: 'GPU ファン',
        estimated: 'Level 推定値',
      },
      modeTitle: 'サーマルモード',
      modes: {
        quiet: { name: '静音', desc: '静音優先で上昇傾きを抑えます' },
        balanced: { name: 'バランス', desc: '通常作業向けの標準自動制御' },
        performance: { name: 'パフォーマンス', desc: '高出力と冷却マージンを優先' },
        master: { name: 'カスタム制御', desc: 'FanControl の曲線または固定値で制御' },
      },
      quickTitle: 'クイック操作と制御方式',
      maxFanTitle: '最大冷却 (Max Fan)',
      maxFanDesc: '即時に最大回転数で冷却します（終了時に自動解除）',
      strategyTitle: 'ファン制御権',
      strategies: {
        'bios-auto': 'BIOS 自動制御',
        curve: 'カスタム曲線',
        manual: '固定 RPM 制御',
      },
      manualTitle: 'デュアルファン手動目標',
      linkFans: 'CPU / GPU 連動',
      cpuFanLabel: 'CPU 目標 RPM',
      gpuFanLabel: 'GPU 目標 RPM',
      applyManual: '手動設定を適用',
      curveCpu: 'CPU ファン曲線',
      curveGpu: 'GPU ファン曲線',
      activeTag: '曲線適用中',
      standbyTag: '保存済み（カスタム制御で有効）',
      addPoint: '制御点を追加',
      removePoint: '末尾点を削除',
      responseTime: '昇速応答時間',
      loweringDelay: '減速ディレイ',
      highTempProtect: '92°C 過熱フル回転保護',
      highTempDesc: '92°C 以上で即座に最大回転へ引き上げて安全を確保します',
      applyCurve: '保存して適用',
      reset: 'リセット',
      presets: { quiet: '静音', balanced: 'バランス', aggressive: '積極冷却' },
      probeTitle: 'OMEN WMI ハードウェア検出',
      safetyTitle: '安全保護・動作ポリシー',
      traceTitle: '直近の BIOS / WMI コマンド履歴',
      copyDiag: '診断 JSON をコピー',
      copiedDiag: '診断情報をコピーしました',
      emptyLogs: 'コマンド履歴またはサイドカーログはまだありません',
      sidecarLogsTitle: 'サイドカープロセスログ',
      seconds: '秒',
      enabled: '有効',
      disabled: '無効',
      yes: '対応',
      no: '非対応',
      probe: {
        category: 'WMI 検出結果',
        swFanControl: 'SwFanControl',
        thermalPolicy: 'サーマルポリシー',
        adapterWatts: 'AC アダプタ容量',
        fanCount: 'ファン数',
        safeRange: '安全回転数範囲',
      },
      safetyLabels: {
        restoreBiosOnExit: '停止・スリープ時に BIOS 自動制御へ戻す',
        dryRunWrites: 'ドライランモード（ログ記録のみ）',
        simulationMode: '強制模擬プレビューモード',
      },
      traceCols: {
        op: '操作',
        cmd: 'コマンド',
        payload: 'ペイロード',
        status: '状態',
      },
    },
  };

  function pickCopy(locale) {
    var low = String(locale || '').toLowerCase();
    if (low.indexOf('zh') === 0) return COPY['zh-CN'];
    if (low.indexOf('ja') === 0) return COPY['ja-JP'];
    return COPY['en-US'];
  }

  function clamp(v, minV, maxV) {
    return Math.max(minV, Math.min(maxV, v));
  }

  function tempToX(temp) {
    var ratio = (clamp(temp, TEMP_MIN, TEMP_MAX) - TEMP_MIN) / (TEMP_MAX - TEMP_MIN);
    return PAD_L + ratio * (SVG_W - PAD_L - PAD_R);
  }

  function xToTemp(x) {
    var ratio = clamp((x - PAD_L) / (SVG_W - PAD_L - PAD_R), 0, 1);
    return Math.round(TEMP_MIN + ratio * (TEMP_MAX - TEMP_MIN));
  }

  function rpmToY(rpm, minRPM, maxRPM) {
    var span = Math.max(100, maxRPM - minRPM);
    var ratio = clamp((rpm - minRPM) / span, 0, 1);
    return PAD_T + (1 - ratio) * (SVG_H - PAD_T - PAD_B);
  }

  function yToRpm(y, minRPM, maxRPM) {
    var span = Math.max(100, maxRPM - minRPM);
    var ratio = clamp(1 - (y - PAD_T) / (SVG_H - PAD_T - PAD_B), 0, 1);
    return Math.round((minRPM + ratio * span) / 100) * 100;
  }

  function interpRpm(points, temp, minRPM) {
    if (!points || points.length === 0) return minRPM;
    if (temp <= points[0].temperature) return points[0].rpm;
    var last = points[points.length - 1];
    if (temp >= last.temperature) return last.rpm;
    for (var i = 1; i < points.length; i++) {
      var l = points[i - 1];
      var r = points[i];
      if (temp <= r.temperature) {
        var span = r.temperature - l.temperature;
        if (span <= 0) return r.rpm;
        return Math.round(l.rpm + ((temp - l.temperature) / span) * (r.rpm - l.rpm));
      }
    }
    return last.rpm;
  }

  function tempBarColor(temp) {
    if (temp >= 85) return '#ef4444';
    if (temp >= 72) return '#f59e0b';
    return '#10b981';
  }

  function InteractiveCurveSvg(props) {
    var points = props.points || [];
    var minRPM = props.minRPM || 1200;
    var maxRPM = props.maxRPM || 5800;
    var currentTemp = props.currentTemp || 0;
    var accent = props.accent || '#3b82f6';
    var disabled = props.disabled;
    var onChange = props.onChange;

    var svgRef = React.useRef(null);
    var dragIdxState = React.useState(-1);
    var dragIdx = dragIdxState[0];
    var setDragIdx = dragIdxState[1];

    var sorted = React.useMemo(function () {
      return points.slice().sort(function (a, b) { return a.temperature - b.temperature; });
    }, [points]);

    function clientToSvg(clientX, clientY) {
      var svg = svgRef.current;
      if (!svg) return null;
      var rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return {
        x: ((clientX - rect.left) / rect.width) * SVG_W,
        y: ((clientY - rect.top) / rect.height) * SVG_H,
      };
    }

    function updatePointAt(idx, nextTemp, nextRpm) {
      if (disabled) return;
      var updated = sorted.map(function (pt, i) {
        return i === idx ? { temperature: nextTemp, rpm: nextRpm } : Object.assign({}, pt);
      });
      updated.sort(function (a, b) { return a.temperature - b.temperature; });
      onChange(updated);
    }

    function handlePointerMove(e) {
      if (dragIdx < 0 || disabled) return;
      var pt = clientToSvg(e.clientX, e.clientY);
      if (!pt) return;
      updatePointAt(dragIdx, xToTemp(pt.x), yToRpm(pt.y, minRPM, maxRPM));
    }

    function handlePointerUp() {
      if (dragIdx >= 0) setDragIdx(-1);
    }

    function handleDoubleClick(e) {
      if (disabled || sorted.length >= 9) return;
      var pt = clientToSvg(e.clientX, e.clientY);
      if (!pt) return;
      var newT = xToTemp(pt.x);
      var newR = yToRpm(pt.y, minRPM, maxRPM);
      if (sorted.some(function (item) { return Math.abs(item.temperature - newT) <= 2; })) return;
      var next = sorted.concat([{ temperature: newT, rpm: newR }]);
      next.sort(function (a, b) { return a.temperature - b.temperature; });
      onChange(next);
    }

    var polyPoints = sorted.map(function (pt) {
      return tempToX(pt.temperature).toFixed(1) + ',' + rpmToY(pt.rpm, minRPM, maxRPM).toFixed(1);
    }).join(' ');

    var areaPath = '';
    if (sorted.length > 0) {
      var firstX = tempToX(sorted[0].temperature).toFixed(1);
      var lastX = tempToX(sorted[sorted.length - 1].temperature).toFixed(1);
      var bottomY = (SVG_H - PAD_B).toFixed(1);
      areaPath = 'M ' + firstX + ',' + bottomY + ' ' +
        sorted.map(function (pt) {
          return 'L ' + tempToX(pt.temperature).toFixed(1) + ',' + rpmToY(pt.rpm, minRPM, maxRPM).toFixed(1);
        }).join(' ') +
        ' L ' + lastX + ',' + bottomY + ' Z';
    }

    var tempTicks = [40, 55, 70, 85, 100];
    var rpmTicks = [minRPM, Math.round((minRPM + maxRPM) / 2 / 100) * 100, maxRPM];
    var curX = currentTemp > 0 ? tempToX(currentTemp) : null;
    var curTargetRpm = currentTemp > 0 ? interpRpm(sorted, currentTemp, minRPM) : null;
    var curY = curTargetRpm !== null ? rpmToY(curTargetRpm, minRPM, maxRPM) : null;

    return h('div', { className: 'omen-svg-wrap' },
      h('svg', {
        ref: svgRef,
        viewBox: '0 0 ' + SVG_W + ' ' + SVG_H,
        className: 'omen-svg-canvas',
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerLeave: handlePointerUp,
        onDoubleClick: handleDoubleClick,
      },
        rpmTicks.map(function (val) {
          var y = rpmToY(val, minRPM, maxRPM);
          return h('g', { key: 'r-' + val },
            h('line', {
              x1: PAD_L, y1: y, x2: SVG_W - PAD_R, y2: y,
              stroke: 'currentColor', strokeOpacity: 0.12, strokeDasharray: '3 3',
            }),
            h('text', {
              x: PAD_L - 6, y: y + 3, textAnchor: 'end',
              fontSize: 10, fill: 'currentColor', fillOpacity: 0.58,
            }, String(val))
          );
        }),
        tempTicks.map(function (val) {
          var x = tempToX(val);
          return h('g', { key: 't-' + val },
            h('line', {
              x1: x, y1: PAD_T, x2: x, y2: SVG_H - PAD_B,
              stroke: 'currentColor', strokeOpacity: 0.1, strokeDasharray: '3 3',
            }),
            h('text', {
              x: x, y: SVG_H - 10, textAnchor: 'middle',
              fontSize: 10, fill: 'currentColor', fillOpacity: 0.58,
            }, val + '°C')
          );
        }),
        areaPath && h('path', { d: areaPath, fill: accent, fillOpacity: 0.14 }),
        polyPoints && h('polyline', {
          points: polyPoints,
          fill: 'none',
          stroke: accent,
          strokeWidth: 2.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        curX !== null && curY !== null && h('g', null,
          h('line', {
            x1: curX, y1: PAD_T, x2: curX, y2: SVG_H - PAD_B,
            stroke: '#10b981', strokeWidth: 1.5, strokeDasharray: '4 3', strokeOpacity: 0.85,
          }),
          h('circle', {
            cx: curX, cy: curY, r: 4.5,
            fill: '#10b981', stroke: 'var(--card)', strokeWidth: 1.5,
          })
        ),
        sorted.map(function (pt, idx) {
          var cx = tempToX(pt.temperature);
          var cy = rpmToY(pt.rpm, minRPM, maxRPM);
          var isDragging = dragIdx === idx;
          return h('g', { key: idx },
            h('circle', {
              cx: cx, cy: cy, r: isDragging ? 7 : 5.5,
              fill: isDragging ? '#ffffff' : accent,
              stroke: accent, strokeWidth: 2,
              className: 'omen-curve-point',
              onPointerDown: function (e) {
                if (disabled) return;
                e.preventDefault();
                if (e.currentTarget.setPointerCapture) {
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
                setDragIdx(idx);
              },
            }),
            isDragging && h('text', {
              x: cx, y: Math.max(12, cy - 12), textAnchor: 'middle',
              fontSize: 10.5, fontWeight: 700, fill: 'currentColor',
            }, Math.round(pt.temperature) + '°C · ' + Math.round(pt.rpm) + ' RPM')
          );
        })
      )
    );
  }

  function OmenControlPage(props) {
    var host = props.host;
    var ui = host.ui;
    var icons = host.icons;

    var localeState = React.useState(host.locale.current());
    var locale = localeState[0];
    var setLocale = localeState[1];
    React.useEffect(function () {
      return host.locale.subscribe(setLocale);
    }, [host]);
    var t = pickCopy(locale);

    var tabState = React.useState('overview');
    var activeTab = tabState[0];
    var setActiveTab = tabState[1];

    var statusState = React.useState(null);
    var status = statusState[0];
    var setStatus = statusState[1];

    var manualDraftState = React.useState(null);
    var manualDraft = manualDraftState[0];
    var setManualDraft = manualDraftState[1];

    var curveDraftState = React.useState(null);
    var curveDraft = curveDraftState[0];
    var setCurveDraft = curveDraftState[1];

    var busyState = React.useState('');
    var pendingMethod = busyState[0];
    var setPendingMethod = busyState[1];

    var logsVisibleState = React.useState(false);
    var showLogs = logsVisibleState[0];
    var setShowLogs = logsVisibleState[1];

    var sidecarLogsState = React.useState([]);
    var sidecarLogs = sidecarLogsState[0];
    var setSidecarLogs = sidecarLogsState[1];

    function syncFromStatus(next) {
      if (!next) return;
      setStatus(next);
      setManualDraft(function (prev) {
        return prev || Object.assign({}, next.manual);
      });
      setCurveDraft(function (prev) {
        if (prev) return prev;
        return {
          cpu: Object.assign({}, next.curves.cpu, { points: next.curves.cpu.points.slice() }),
          gpu: Object.assign({}, next.curves.gpu, { points: next.curves.gpu.points.slice() }),
        };
      });
    }

    var loadStatus = React.useCallback(function () {
      return host.invoke('get-status').then(function (res) {
        syncFromStatus(res);
      }).catch(function (err) {
        host.toast.error(err && err.message ? err.message : String(err));
      });
    }, [host]);

    React.useEffect(function () {
      void loadStatus();
      var unsub = host.subscribe('status-changed', function (payload) {
        setStatus(payload);
      });
      var timer = window.setInterval(function () {
        void host.invoke('get-status').then(function (res) {
          setStatus(res);
        }).catch(function () {});
      }, 2000);
      return function () {
        unsub();
        window.clearInterval(timer);
      };
    }, [host, loadStatus]);

    function runMethod(method, payload, forceDraftSync) {
      setPendingMethod(method);
      return host.invoke(method, payload || {}).then(function (res) {
        setStatus(res);
        if (forceDraftSync && res) {
          setManualDraft(Object.assign({}, res.manual));
          setCurveDraft({
            cpu: Object.assign({}, res.curves.cpu, { points: res.curves.cpu.points.slice() }),
            gpu: Object.assign({}, res.curves.gpu, { points: res.curves.gpu.points.slice() }),
          });
        }
        return res;
      }).catch(function (err) {
        host.toast.error(err && err.message ? err.message : String(err));
      }).finally(function () {
        setPendingMethod('');
      });
    }

    function openOrRefreshLogs() {
      var next = !showLogs;
      setShowLogs(next);
      if (next) {
        void host.getLogs().then(setSidecarLogs).catch(function () {});
      }
    }

    if (!status) {
      return h(ui.Card, { padding: 'lg', className: 'text-center text-sm text-muted-foreground' },
        t.subtitle + ' ...'
      );
    }

    var minRpm = status.minFanRpm || 1200;
    var maxRpm = status.maxFanRpm || 6000;
    var isLive = status.hardwareMode === 'live';
    var manual = manualDraft || status.manual || { cpuRpm: 2800, gpuRpm: 2600, linked: true };
    var curves = curveDraft || status.curves;
    var safety = status.safety || {};

    function updateCurveField(target, field, value) {
      setCurveDraft(function (prev) {
        var base = prev || curves;
        var nextTarget = Object.assign({}, base[target]);
        nextTarget[field] = value;
        var updated = Object.assign({}, base);
        updated[target] = nextTarget;
        return updated;
      });
    }

    var cpuLoadPct = Math.round(clamp((status.cpuRpm - minRpm) / Math.max(100, maxRpm - minRpm), 0, 1) * 100);
    var gpuLoadPct = Math.round(clamp((status.gpuRpm - minRpm) / Math.max(100, maxRpm - minRpm), 0, 1) * 100);

    function renderCurveCard(target, label, accentColor) {
      var curve = curves[target] || { points: [], responseTime: 2, loweringDelay: 5, highTemperatureProtection: true };
      var curTemp = target === 'cpu' ? status.cpuTemp : status.gpuTemp;
      var activeCurve = status.controlActive && status.controlMode === 'curve';

      return h(ui.Card, { key: target, padding: 'md', className: 'space-y-3' },
        h('div', { className: 'flex flex-wrap items-center justify-between gap-2' },
          h('div', { className: 'flex items-center gap-2' },
            h(icons.fan, { className: 'h-4 w-4 text-primary' }),
            h('span', { className: 'text-sm font-semibold text-foreground' }, label),
            h(ui.Badge, { variant: activeCurve ? 'success' : 'default' },
              activeCurve ? t.activeTag : t.standbyTag)
          ),
          h('div', { className: 'flex items-center gap-1' },
            ['quiet', 'balanced', 'aggressive'].map(function (presetKey) {
              return h(ui.Button, {
                key: presetKey,
                variant: 'ghost',
                size: 'sm',
                disabled: Boolean(pendingMethod),
                onClick: function () {
                  void runMethod('reset-fan-curve', { target: target, preset: presetKey }, true);
                },
              }, t.presets[presetKey]);
            })
          )
        ),

        h(InteractiveCurveSvg, {
          points: curve.points,
          minRPM: minRpm,
          maxRPM: maxRpm,
          currentTemp: curTemp,
          accent: accentColor,
          disabled: Boolean(pendingMethod),
          onChange: function (pts) { updateCurveField(target, 'points', pts); },
        }),

        h('div', { className: 'flex flex-wrap items-center justify-between gap-2' },
          h('div', { className: 'flex items-center gap-2' },
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              icon: h(icons.plus, { className: 'h-3.5 w-3.5' }),
              disabled: Boolean(pendingMethod) || curve.points.length >= 9,
              onClick: function () {
                var sorted = curve.points.slice().sort(function (a, b) { return a.temperature - b.temperature; });
                var midT = 62;
                while (sorted.some(function (p) { return Math.abs(p.temperature - midT) <= 3; }) && midT < 94) {
                  midT += 4;
                }
                var midR = interpRpm(sorted, midT, minRpm);
                updateCurveField(target, 'points', sorted.concat([{ temperature: midT, rpm: midR }]));
              },
            }, t.addPoint),
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              icon: h(icons.trash, { className: 'h-3.5 w-3.5' }),
              disabled: Boolean(pendingMethod) || curve.points.length <= 2,
              onClick: function () {
                var sorted = curve.points.slice().sort(function (a, b) { return a.temperature - b.temperature; });
                if (sorted.length <= 2) return;
                sorted.splice(sorted.length - 2, 1);
                updateCurveField(target, 'points', sorted);
              },
            }, t.removePoint)
          ),
          h('span', { className: 'text-xs text-muted-foreground tabular-nums' },
            curve.points.length + ' pts'
          )
        ),

        h('div', { className: 'omen-curve-options border-t border-border/60 pt-3' },
          h(ui.NumberInput, {
            label: t.responseTime,
            value: curve.responseTime,
            min: 0, max: 60, step: 1, suffix: t.seconds,
            disabled: Boolean(pendingMethod),
            onChange: function (val) { updateCurveField(target, 'responseTime', val); },
          }),
          h(ui.NumberInput, {
            label: t.loweringDelay,
            value: curve.loweringDelay,
            min: 0, max: 300, step: 1, suffix: t.seconds,
            disabled: Boolean(pendingMethod),
            onChange: function (val) { updateCurveField(target, 'loweringDelay', val); },
          })
        ),

        h('div', { className: 'flex items-center justify-between gap-3 pt-1' },
          h('div', null,
            h('div', { className: 'text-xs font-medium text-foreground' }, t.highTempProtect),
            h('div', { className: 'text-[11px] text-muted-foreground' }, t.highTempDesc)
          ),
          h(ui.ToggleSwitch, {
            enabled: curve.highTemperatureProtection !== false,
            disabled: Boolean(pendingMethod),
            size: 'sm',
            color: 'blue',
            onChange: function (val) { updateCurveField(target, 'highTemperatureProtection', val); },
          })
        ),

        h('div', { className: 'flex justify-end gap-2 border-t border-border/60 pt-3' },
          h(ui.Button, {
            variant: 'outline', size: 'sm',
            disabled: Boolean(pendingMethod),
            onClick: function () { void runMethod('reset-fan-curve', { target: target, preset: 'balanced' }, true); },
          }, t.reset),
          h(ui.Button, {
            variant: 'primary', size: 'sm',
            loading: pendingMethod === 'set-fan-curve',
            disabled: Boolean(pendingMethod),
            onClick: function () { void runMethod('set-fan-curve', { target: target, curve: curve }, true); },
          }, t.applyCurve)
        )
      );
    }

    var modeCards = [
      { key: 'quiet', icon: icons.wind },
      { key: 'balanced', icon: icons.activity },
      { key: 'performance', icon: icons.flame },
      { key: 'master', icon: icons.sliders },
    ];

    return h('div', { className: 'omen-page' },
      h(ui.Card, { padding: 'md' },
        h('div', { className: 'omen-hero' },
          h('div', { className: 'omen-brand-wrap' },
            h('div', { className: 'omen-brand-icon-box' },
              h('img', { src: host.assetURL('ui/assets/omen.png'), alt: 'OMEN', className: 'omen-brand-logo' })
            ),
            h('div', { className: 'min-w-0' },
              h('div', { className: 'omen-title-row' },
                h('h2', { className: 'omen-title' }, 'HP OMEN'),
                h(ui.Badge, { variant: isLive ? 'success' : 'warning' }, isLive ? t.liveMode : t.previewMode),
                safety.dryRunWrites && h(ui.Badge, { variant: 'info' }, t.dryRunTag)
              ),
              h('p', { className: 'omen-subtitle' }, t.subtitle)
            )
          ),
          h('div', { className: 'omen-hero-actions' },
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              icon: h(icons.rotateCcw, { className: 'h-3.5 w-3.5' }),
              loading: pendingMethod === 'restore-auto',
              disabled: Boolean(pendingMethod),
              onClick: function () { void runMethod('restore-auto', {}, true); },
            }, t.restoreAuto),
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              icon: h(icons.terminal, { className: 'h-3.5 w-3.5' }),
              onClick: openOrRefreshLogs,
            }, t.logs),
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              icon: h(icons.refreshCw, { className: 'h-3.5 w-3.5' }),
              loading: pendingMethod === 'refresh-hardware',
              disabled: Boolean(pendingMethod),
              onClick: function () { void runMethod('refresh-hardware', {}, true); },
            }, t.refresh)
          )
        )
      ),

      (!isLive || safety.dryRunWrites) && h('div', { className: 'omen-notice-banner' },
        h('div', { className: 'flex items-center gap-2' },
          h(icons.info, { className: 'h-4 w-4 shrink-0 text-amber-500' }),
          h('span', null, safety.dryRunWrites ? t.dryRunBanner : t.previewBanner)
        )
      ),

      showLogs && h(ui.Card, { padding: 'sm' },
        h('div', { className: 'mb-2 flex items-center justify-between text-xs font-medium text-muted-foreground' },
          h('span', null, t.sidecarLogsTitle),
          h('button', {
            type: 'button',
            className: 'text-primary hover:underline',
            onClick: function () { void host.getLogs().then(setSidecarLogs).catch(function () {}); },
          }, t.refresh)
        ),
        h('pre', { className: 'max-h-40 overflow-auto rounded-lg bg-muted/60 p-2.5 font-mono text-xs text-foreground/85' },
          sidecarLogs.length > 0 ? sidecarLogs.join('\n') : t.emptyLogs
        )
      ),

      h('div', { className: 'omen-kpi-grid' },
        h(ui.Card, { padding: 'md', className: 'omen-kpi-card' },
          h('div', { className: 'omen-kpi-top' },
            h('span', { className: 'omen-kpi-label' }, h(icons.cpu, { className: 'h-3.5 w-3.5' }), t.kpi.cpuTemp),
            status.cpuPowerWatts > 0 && h('span', { className: 'tabular-nums' }, status.cpuPowerWatts.toFixed(1) + ' W')
          ),
          h('div', { className: 'omen-kpi-value-row' },
            h('div', null,
              h('span', { className: 'omen-kpi-value' }, Math.round(status.cpuTemp || 0)),
              h('span', { className: 'omen-kpi-unit' }, '°C')
            )
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', {
              className: 'omen-bar-fill',
              style: { width: clamp(status.cpuTemp, 0, 100) + '%', backgroundColor: tempBarColor(status.cpuTemp) },
            })
          ),
          h('div', { className: 'omen-kpi-meta' }, status.cpuModel || 'CPU')
        ),

        h(ui.Card, { padding: 'md', className: 'omen-kpi-card' },
          h('div', { className: 'omen-kpi-top' },
            h('span', { className: 'omen-kpi-label' }, h(icons.thermometer, { className: 'h-3.5 w-3.5' }), t.kpi.gpuTemp),
            status.gpuPowerWatts > 0 && h('span', { className: 'tabular-nums' }, status.gpuPowerWatts.toFixed(1) + ' W')
          ),
          h('div', { className: 'omen-kpi-value-row' },
            h('div', null,
              h('span', { className: 'omen-kpi-value' }, Math.round(status.gpuTemp || 0)),
              h('span', { className: 'omen-kpi-unit' }, '°C')
            )
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', {
              className: 'omen-bar-fill',
              style: { width: clamp(status.gpuTemp, 0, 100) + '%', backgroundColor: tempBarColor(status.gpuTemp) },
            })
          ),
          h('div', { className: 'omen-kpi-meta' }, status.gpuModel || 'GPU')
        ),

        h(ui.Card, { padding: 'md', className: 'omen-kpi-card' },
          h('div', { className: 'omen-kpi-top' },
            h('span', { className: 'omen-kpi-label' },
              h(icons.fan, { className: status.cpuRpm > 0 ? 'h-3.5 w-3.5 omen-spin text-primary' : 'h-3.5 w-3.5' }),
              t.kpi.cpuFan
            ),
            h('span', { className: 'tabular-nums' }, cpuLoadPct + '%')
          ),
          h('div', { className: 'omen-kpi-value-row' },
            h('div', null,
              h('span', { className: 'omen-kpi-value' }, Math.round(status.cpuRpm || 0)),
              h('span', { className: 'omen-kpi-unit' }, 'RPM')
            ),
            h(ui.Badge, { variant: 'default' }, 'L' + (status.cpuLevel || 0))
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill bg-primary', style: { width: cpuLoadPct + '%' } })
          ),
          h('div', { className: 'omen-kpi-meta' }, t.strategies[status.controlMode] || status.controlMode)
        ),

        h(ui.Card, { padding: 'md', className: 'omen-kpi-card' },
          h('div', { className: 'omen-kpi-top' },
            h('span', { className: 'omen-kpi-label' },
              h(icons.fan, { className: status.gpuRpm > 0 ? 'h-3.5 w-3.5 omen-spin text-primary' : 'h-3.5 w-3.5' }),
              t.kpi.gpuFan
            ),
            h('span', { className: 'tabular-nums' }, gpuLoadPct + '%')
          ),
          h('div', { className: 'omen-kpi-value-row' },
            h('div', null,
              h('span', { className: 'omen-kpi-value' }, Math.round(status.gpuRpm || 0)),
              h('span', { className: 'omen-kpi-unit' }, 'RPM')
            ),
            h(ui.Badge, { variant: 'default' }, 'L' + (status.gpuLevel || 0))
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill bg-primary', style: { width: gpuLoadPct + '%' } })
          ),
          h('div', { className: 'omen-kpi-meta' }, status.maxFan ? t.maxFanTitle : t.kpi.estimated)
        )
      ),

      h('div', { className: 'omen-tabs', role: 'tablist' },
        [
          { id: 'overview', icon: icons.zap, label: t.tabs.overview },
          { id: 'curves', icon: icons.sliders, label: t.tabs.curves },
          { id: 'diagnostics', icon: icons.wrench, label: t.tabs.diagnostics },
        ].map(function (item) {
          return h('button', {
            key: item.id,
            type: 'button',
            role: 'tab',
            className: 'omen-tab',
            'data-active': activeTab === item.id ? 'true' : 'false',
            onClick: function () { setActiveTab(item.id); },
          }, h(item.icon, { className: 'h-4 w-4' }), h('span', null, item.label));
        })
      ),

      activeTab === 'overview' && h('div', { className: 'space-y-4' },
        h(ui.Card, { padding: 'md', className: 'space-y-3' },
          h('div', { className: 'flex items-center justify-between gap-2' },
            h('span', { className: 'text-sm font-semibold text-foreground' }, t.modeTitle),
            h(ui.Badge, { variant: status.thermalMode === 'master' ? 'warning' : 'info' },
              (t.modes[status.thermalMode] && t.modes[status.thermalMode].name) || status.thermalMode)
          ),
          h('div', { className: 'omen-mode-grid' },
            modeCards.map(function (m) {
              var info = t.modes[m.key];
              return h('button', {
                key: m.key,
                type: 'button',
                className: 'omen-mode-btn',
                'data-active': status.thermalMode === m.key ? 'true' : 'false',
                disabled: Boolean(pendingMethod),
                onClick: function () { void runMethod('set-thermal-mode', { mode: m.key }, true); },
              },
                h('div', { className: 'omen-mode-head' },
                  h('span', null, info.name),
                  h(m.icon, { className: 'h-4 w-4 text-primary' })
                ),
                h('div', { className: 'omen-mode-desc' }, info.desc)
              );
            })
          )
        ),

        h('div', { className: 'omen-split-grid' },
          h(ui.Card, { padding: 'md', className: 'space-y-3' },
            h('div', { className: 'text-sm font-semibold text-foreground' }, t.quickTitle),
            h('div', { className: 'omen-control-row' },
              h('div', null,
                h('div', { className: 'text-sm font-medium text-foreground' }, t.maxFanTitle),
                h('div', { className: 'text-xs text-muted-foreground' }, t.maxFanDesc)
              ),
              h(ui.ToggleSwitch, {
                enabled: Boolean(status.maxFan),
                loading: pendingMethod === 'set-max-fan',
                disabled: Boolean(pendingMethod),
                size: 'sm',
                color: 'blue',
                onChange: function (enabled) { void runMethod('set-max-fan', { enabled: enabled }, false); },
              })
            ),
            h('div', { className: 'omen-control-row' },
              h('div', null,
                h('div', { className: 'text-sm font-medium text-foreground' }, t.strategyTitle)
              ),
              h('div', { className: 'w-44' },
                h(ui.Select, {
                  value: status.controlMode,
                  disabled: Boolean(pendingMethod),
                  size: 'sm',
                  options: [
                    { value: 'bios-auto', label: t.strategies['bios-auto'] },
                    { value: 'curve', label: t.strategies.curve },
                    { value: 'manual', label: t.strategies.manual },
                  ],
                  onChange: function (val) { void runMethod('set-control-mode', { mode: String(val) }, true); },
                })
              )
            )
          ),

          h(ui.Card, { padding: 'md', className: 'space-y-3' },
            h('div', { className: 'flex items-center justify-between gap-2' },
              h('span', { className: 'text-sm font-semibold text-foreground' }, t.manualTitle),
              h('label', { className: 'flex cursor-pointer items-center gap-2 text-xs text-muted-foreground' },
                h('span', null, t.linkFans),
                h(ui.ToggleSwitch, {
                  enabled: Boolean(manual.linked),
                  size: 'sm',
                  color: 'blue',
                  onChange: function (linked) {
                    setManualDraft(Object.assign({}, manual, {
                      linked: linked,
                      gpuRpm: linked ? manual.cpuRpm : manual.gpuRpm,
                    }));
                  },
                })
              )
            ),

            h('div', { className: 'omen-slider-row' },
              h(ui.Slider, {
                label: t.cpuFanLabel,
                value: manual.cpuRpm,
                min: minRpm,
                max: maxRpm,
                step: 100,
                showValue: false,
                onChange: function (val) {
                  setManualDraft(Object.assign({}, manual, {
                    cpuRpm: val,
                    gpuRpm: manual.linked ? val : manual.gpuRpm,
                  }));
                },
              }),
              h(ui.NumberInput, {
                value: manual.cpuRpm,
                min: minRpm,
                max: maxRpm,
                step: 100,
                suffix: 'RPM',
                onChange: function (val) {
                  setManualDraft(Object.assign({}, manual, {
                    cpuRpm: val,
                    gpuRpm: manual.linked ? val : manual.gpuRpm,
                  }));
                },
              })
            ),

            h('div', { className: 'omen-slider-row' },
              h(ui.Slider, {
                label: t.gpuFanLabel,
                value: manual.linked ? manual.cpuRpm : manual.gpuRpm,
                min: minRpm,
                max: maxRpm,
                step: 100,
                showValue: false,
                disabled: Boolean(manual.linked),
                onChange: function (val) {
                  setManualDraft(Object.assign({}, manual, { gpuRpm: val }));
                },
              }),
              h(ui.NumberInput, {
                value: manual.linked ? manual.cpuRpm : manual.gpuRpm,
                min: minRpm,
                max: maxRpm,
                step: 100,
                suffix: 'RPM',
                disabled: Boolean(manual.linked),
                onChange: function (val) {
                  setManualDraft(Object.assign({}, manual, { gpuRpm: val }));
                },
              })
            ),

            h('div', { className: 'flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3' },
              h('div', { className: 'flex flex-wrap gap-1.5' },
                [0.3, 0.55, 0.75, 1].map(function (pct) {
                  var targetRpm = Math.round((minRpm + (maxRpm - minRpm) * pct) / 100) * 100;
                  return h(ui.Button, {
                    key: pct,
                    variant: 'outline',
                    size: 'sm',
                    onClick: function () {
                      setManualDraft(Object.assign({}, manual, { cpuRpm: targetRpm, gpuRpm: targetRpm }));
                    },
                  }, Math.round(pct * 100) + '%');
                })
              ),
              h(ui.Button, {
                variant: 'primary',
                size: 'sm',
                loading: pendingMethod === 'set-manual-fan',
                disabled: Boolean(pendingMethod),
                onClick: function () { void runMethod('set-manual-fan', manual, true); },
              }, t.applyManual)
            )
          )
        )
      ),

      activeTab === 'curves' && h('div', { className: 'omen-curve-grid' },
        renderCurveCard('cpu', t.curveCpu, '#3b82f6'),
        renderCurveCard('gpu', t.curveGpu, '#8b5cf6')
      ),

      activeTab === 'diagnostics' && h('div', { className: 'space-y-4' },
        h(ui.Card, { padding: 'md', className: 'space-y-3' },
          h('div', { className: 'flex flex-wrap items-center justify-between gap-2' },
            h('span', { className: 'text-sm font-semibold text-foreground' }, t.probeTitle),
            h(ui.Button, {
              variant: 'outline',
              size: 'sm',
              onClick: function () {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                  void navigator.clipboard.writeText(JSON.stringify(status, null, 2)).then(function () {
                    host.toast.success(t.copiedDiag);
                  }).catch(function () {});
                }
              },
            }, t.copyDiag)
          ),
          h('div', { className: 'omen-probe-grid' },
            [
              { label: t.probe.category, val: status.wmiProbe && status.wmiProbe.category || '-' },
              { label: t.probe.swFanControl, val: status.wmiProbe && status.wmiProbe.swFanControl ? t.yes : t.no },
              { label: t.probe.thermalPolicy, val: status.wmiProbe && status.wmiProbe.thermalPolicyVersion ? 'v' + status.wmiProbe.thermalPolicyVersion : '-' },
              { label: t.probe.adapterWatts, val: status.wmiProbe && status.wmiProbe.adapterWatts ? status.wmiProbe.adapterWatts + ' W' : '-' },
              { label: t.probe.fanCount, val: String((status.wmiProbe && status.wmiProbe.fanCount) || 2) },
              { label: t.probe.safeRange, val: minRpm + ' - ' + maxRpm + ' RPM' },
            ].map(function (cell) {
              return h('div', { key: cell.label, className: 'omen-probe-cell' },
                h('div', { className: 'omen-probe-label' }, cell.label),
                h('div', { className: 'omen-probe-val' }, cell.val)
              );
            })
          ),
          status.wmiProbe && status.wmiProbe.reason && h('div', { className: 'text-xs text-muted-foreground' },
            status.wmiProbe.reason
          )
        ),

        h(ui.Card, { padding: 'md', className: 'space-y-2' },
          h('div', { className: 'text-sm font-semibold text-foreground mb-1' }, t.safetyTitle),
          [
            { key: 'restoreBiosOnExit', label: t.safetyLabels.restoreBiosOnExit },
            { key: 'dryRunWrites', label: t.safetyLabels.dryRunWrites },
            { key: 'simulationMode', label: t.safetyLabels.simulationMode },
          ].map(function (item) {
            return h('div', { key: item.key, className: 'omen-control-row' },
              h('span', { className: 'text-sm text-foreground' }, item.label),
              h(ui.ToggleSwitch, {
                enabled: Boolean(safety[item.key]),
                size: 'sm',
                color: 'blue',
                onChange: function (val) {
                  var nextSafety = Object.assign({}, safety);
                  nextSafety[item.key] = val;
                  void runMethod('set-safety-options', nextSafety, false);
                },
              })
            );
          })
        ),

        h(ui.Card, { padding: 'md', className: 'space-y-3' },
          h('div', { className: 'text-sm font-semibold text-foreground' }, t.traceTitle),
          !status.commandLogs || status.commandLogs.length === 0
            ? h('div', { className: 'text-xs text-muted-foreground' }, t.emptyLogs)
            : h('div', { className: 'max-h-56 overflow-auto rounded-lg border border-border/60' },
                h('table', { className: 'w-full text-left text-xs' },
                  h('thead', { className: 'bg-muted/50 text-muted-foreground' },
                    h('tr', null,
                      h('th', { className: 'px-2.5 py-1.5' }, t.traceCols.op),
                      h('th', { className: 'px-2.5 py-1.5' }, t.traceCols.cmd),
                      h('th', { className: 'px-2.5 py-1.5' }, t.traceCols.payload),
                      h('th', { className: 'px-2.5 py-1.5' }, t.traceCols.status)
                    )
                  ),
                  h('tbody', null,
                    status.commandLogs.map(function (entry, idx) {
                      return h('tr', { key: idx, className: 'border-t border-border/50 font-mono' },
                        h('td', { className: 'px-2.5 py-1.5 font-sans' }, entry.operation),
                        h('td', { className: 'px-2.5 py-1.5' }, entry.commandType),
                        h('td', { className: 'px-2.5 py-1.5' }, entry.payloadHex),
                        h('td', { className: 'px-2.5 py-1.5 font-sans' },
                          (entry.dryRun ? 'dry-run' : entry.simulated ? 'preview' : entry.ok ? 'ok' : entry.message)
                        )
                      );
                    })
                  )
                )
              )
        )
      )
    );
  }

  runtime.registerPage({
    id: 'omen-fan',
    hideDefaultHeader: true,
    component: OmenControlPage,
  });
})();
