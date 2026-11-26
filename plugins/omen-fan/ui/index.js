(function () {
  'use strict';

  var runtime = window.FanControlPluginHost;
  if (!runtime || runtime.version !== 1 || !runtime.React || !runtime.ui) {
    throw new Error('FanControlPluginHost v1 is required');
  }

  var React = runtime.React;
  var h = React.createElement;

  var SVG_W = 460;
  var SVG_H = 216;
  var PAD_L = 46;
  var PAD_R = 16;
  var PAD_T = 18;
  var PAD_B = 30;
  var TEMP_MIN = 35;
  var TEMP_MAX = 100;

  var COPY = {
    'zh-CN': {
      subtitle: 'HP OMEN WMI 风扇曲线、功耗释放、硬件开关与 OMEN Hub 兼容中心',
      liveMode: 'WMI 实机连接',
      previewMode: '模拟预览模式',
      dryRunTag: '空跑不写硬件',
      observeTag: '只读监测中',
      restoreAuto: '恢复 BIOS 自动',
      refresh: '刷新',
      maxFanQuick: '一键强冷',
      maxFanActive: '强冷全速中',
      oghBadges: {
        notRunning: 'OGH 未运行',
        coexist: 'OGH 智能共存',
        observe: 'OGH 仅监测',
        takeover: '积极接管中',
        override: '检测到 OGH 改写',
      },
      banners: {
        overrideTitle: '检测到 OMEN Gaming Hub 同步修改了风扇目标。你可以切换为「仅监测」交由官方软件控制，或启用「积极接管」。',
        switchObserve: '切换仅监测',
        switchTakeover: '启用积极接管',
        observeInfo: '当前处于「仅监测模式」，FanControl 只读取温度与转速，所有风扇与功耗控制保留给 OMEN Gaming Hub。',
        backCoexist: '切回智能共存',
        dryRun: '安全空跑已开启：所有调速与硬件控制帧仅记录在指令追踪表中，不写入真实 BIOS。',
        preview: '当前设备未检测到 HP OMEN SwFanControl WMI 或开启了模拟模式：全部功能支持实时模拟交互。',
      },
      tabs: {
        overview: '性能与风扇',
        curves: '双风扇曲线',
        hardware: '功耗与硬件',
        diagnostics: 'OGH 兼容与诊断',
      },
      kpi: {
        cpuTemp: 'CPU 温度',
        gpuTemp: 'GPU 温度',
        cpuFan: 'CPU 风扇',
        gpuFan: 'GPU 风扇',
        estimated: 'Level 估算',
        tachDirect: 'Tachometer 直读',
        chassis: 'BIOS 机身传感器',
      },
      modeTitle: '散热与性能模式',
      policyLabel: '热策略版本',
      modes: {
        quiet: { name: '安静 / 酷冷', desc: '低噪声巡航，按热策略下发静谧配置文件' },
        balanced: { name: '均衡模式', desc: '日常办公与轻负载自动平衡温度与噪音' },
        performance: { name: '狂暴性能', desc: '解锁高功耗边界与更大散热冗余' },
        master: { name: '自定义接管', desc: '由 FanControl 按双曲线或定速接管风扇' },
      },
      quickTitle: '控制权与 OGH 策略',
      strategyTitle: '风扇控制权',
      strategies: {
        'bios-auto': 'BIOS 自动',
        curve: '温控曲线',
        manual: '固定定速',
      },
      maxFanTitle: '一键强冷 (Max Fan)',
      maxFanDesc: '立即解除转速限制全速排风（切换模式或退出时自动释放）',
      oghStrategyLabel: 'OMEN Hub 兼容模式',
      oghStrategyHint: '检测到 OMEN Hub 运行时，推荐使用智能共存或仅监测避免 WMI 抢占',
      oghShort: {
        coexist: '智能共存',
        observe: '仅监测',
        takeover: '积极接管',
      },
      manualTitle: '双风扇手动定速',
      linkFans: 'CPU / GPU 联动',
      cpuFanLabel: 'CPU 目标转速',
      gpuFanLabel: 'GPU 目标转速',
      applyManual: '应用手动转速',
      observeDisabledHint: '仅监测模式下禁止写入风扇设定',
      curveCpu: 'CPU 风扇曲线',
      curveGpu: 'GPU 风扇曲线',
      activeTag: '接管生效中',
      standbyTag: '已保存（启用曲线后生效）',
      addPoint: '加点',
      removePoint: '减点',
      responseTime: '升温响应时间',
      loweringDelay: '降温延迟',
      highTempProtect: '92°C 过温满速保护',
      highTempDesc: 'CPU 或 GPU 达到 92°C 时立即全速运行确保安全',
      applyAndActivateCurve: '保存并启用曲线',
      applyCurve: '保存曲线',
      reset: '重置',
      presets: { quiet: '安静', balanced: '均衡', aggressive: '激进' },
      seconds: '秒',
      gpuPower: {
        title: 'GPU 功耗释放 (TGP / Dynamic Boost)',
        desc: '通过 WMI 0x22 切换显卡功耗上限并执行 0x21 回读校验',
        minimum: '基础 TGP',
        medium: '自定义 TGP',
        maximum: '满血 + Dynamic Boost',
        readback: '回读状态',
        verified: '已校验',
      },
      cpuPower: {
        title: 'CPU 功耗墙 (PL1 / PL2)',
        desc: '通过 WMI 0x29 设置长时 (PL1) 与短时 (PL2) 功率上限，重设模式后由 BIOS 接回',
        pl1: 'PL1 持续功耗上限',
        pl2: 'PL2 短时峰值上限',
        apply: '应用功耗限制',
        reset: '恢复 BIOS 默认',
        conflictWarn: '检测到外部调压/功耗工具运行中：',
      },
      batteryCare: {
        title: '电池养护模式 (80% 充电上限)',
        desc: '限制电池充至约 80% 以延缓老化（与 OMEN Gaming Hub 共用同一 BIOS 接口）',
      },
      overdrive: {
        title: '屏幕响应加速 (Display Overdrive)',
        desc: '开启 165Hz+ OMEN 面板像素极速响应以减少高速画面拖影',
      },
      hwInfoTitle: '硬件连接与保护状态（只读）',
      muxLabel: '显卡直连模式 (MUX)',
      muxMap: { hybrid: '混合输出 (MSHybrid)', discrete: '独显直连 (Discrete)', optimus: 'Optimus', unknown: '未上报' },
      adapterLabel: '接入电源 / 出厂规格',
      ocpOtpLabel: '硬件保护标志',
      chassisTempLabel: 'BIOS 机身/IR 温度',
      supportBadge: { supported: '硬件支持', unsupported: '当前机型不支持', preview: '模拟可用' },
      oghCenterTitle: 'OMEN Gaming Hub 兼容中心',
      oghCenterDesc: '实时扫描 HP OMEN 后台服务与 WMI 冲突状态，按需选择控制权归属。',
      rescanOgh: '重新检测',
      oghServicesLabel: '检测到的 OGH 服务',
      oghProcsLabel: '运行中的 OGH 进程',
      oghNone: '未检测到运行中的服务或进程',
      oghOverridesLabel: '累计冲突回弹次数',
      oghModeCards: {
        coexist: { name: '智能共存（推荐）', desc: '检测到 OGH 运行时启动不抢占控制权，降低轮询频率并自动监测外部改写' },
        observe: { name: '仅监测（由 OGH 控制）', desc: '完全交由 OMEN Gaming Hub 控制，FanControl 仅展示温度与风扇状态' },
        takeover: { name: '积极接管（定时保活）', desc: '15 秒定期保活风扇与强冷指令，建议此时退出或停用 OGH 温控模块' },
      },
      safetyTitle: '安全保护与运行策略',
      safetyLabels: {
        restoreBiosOnExit: '退出或休眠时自动恢复 BIOS 控制',
        dryRunWrites: '安全空跑模式（仅记录指令，不写入硬件）',
        simulationMode: '强制模拟预览模式',
      },
      probeTitle: 'OMEN WMI 硬件能力探测矩阵',
      copyDiag: '复制诊断 JSON',
      copiedDiag: '已复制诊断信息',
      traceTitle: '最近 BIOS / WMI 指令追踪',
      sidecarLogs: '侧车进程调试日志',
      emptyLogs: '尚未执行写指令或侧车日志为空',
      probe: {
        category: 'WMI 状态',
        swFanControl: 'SwFanControl',
        thermalPolicy: '热策略版本',
        extremeSupport: 'Extreme 支持/解锁',
        adapterWatts: '出厂适配器',
        fanCount: '风扇数量',
        safeRange: '安全转速范围',
        irSensor: 'IR 机身传感器',
      },
      traceCols: { op: '操作', cmd: '指令码', payload: '数据帧', status: '结果' },
      yes: '支持',
      no: '否',
    },
    'en-US': {
      subtitle: 'HP OMEN WMI Dual-Fan Curves, Power Controls, Hardware Toggles & OGH Compatibility',
      liveMode: 'OMEN WMI Live',
      previewMode: 'Preview Simulation',
      dryRunTag: 'Dry-Run Mode',
      observeTag: 'Observe Only',
      restoreAuto: 'Restore BIOS Auto',
      refresh: 'Refresh',
      maxFanQuick: 'Max Fan',
      maxFanActive: 'Max Fan Active',
      oghBadges: {
        notRunning: 'OGH Idle',
        coexist: 'OGH Coexist',
        observe: 'OGH Observe',
        takeover: 'Force Takeover',
        override: 'OGH Override Detected',
      },
      banners: {
        overrideTitle: 'OMEN Gaming Hub modified the active fan levels. Switch to Observe mode or Force Takeover.',
        switchObserve: 'Switch to Observe',
        switchTakeover: 'Force Takeover',
        observeInfo: 'Observe mode active: FanControl reads sensors only while OMEN Gaming Hub keeps full control.',
        backCoexist: 'Use Coexist Mode',
        dryRun: 'Dry-run enabled: WMI write frames are traced in logs without writing BIOS registers.',
        preview: 'OMEN SwFanControl WMI is unavailable or simulated: all tabs remain interactive for preview.',
      },
      tabs: {
        overview: 'Thermal & Fans',
        curves: 'Fan Curves',
        hardware: 'Power & Hardware',
        diagnostics: 'OGH & Diagnostics',
      },
      kpi: {
        cpuTemp: 'CPU Temp',
        gpuTemp: 'GPU Temp',
        cpuFan: 'CPU Fan',
        gpuFan: 'GPU Fan',
        estimated: 'Estimated RPM',
        tachDirect: 'Direct Tachometer',
        chassis: 'BIOS Chassis Sensor',
      },
      modeTitle: 'Thermal & Performance Mode',
      policyLabel: 'Thermal Policy',
      modes: {
        quiet: { name: 'Quiet / Cool', desc: 'Low-noise thermal policy' },
        balanced: { name: 'Balanced', desc: 'Daily acoustic & thermal balance' },
        performance: { name: 'Performance', desc: 'High power limits & cooling headroom' },
        master: { name: 'Custom Master', desc: 'Managed by FanControl curve or manual RPM' },
      },
      quickTitle: 'Control Strategy & OGH Policy',
      strategyTitle: 'Fan Control Source',
      strategies: { 'bios-auto': 'BIOS Auto', curve: 'Custom Curves', manual: 'Manual RPM' },
      maxFanTitle: 'Max Fan Boost',
      maxFanDesc: 'Immediate 100% fan speed (auto-released on mode change or exit)',
      oghStrategyLabel: 'OMEN Hub Compatibility',
      oghStrategyHint: 'Use Coexist or Observe when OMEN Gaming Hub services are active',
      oghShort: { coexist: 'Coexist', observe: 'Observe', takeover: 'Takeover' },
      manualTitle: 'Dual-Fan Manual Target',
      linkFans: 'Link CPU / GPU',
      cpuFanLabel: 'CPU Target RPM',
      gpuFanLabel: 'GPU Target RPM',
      applyManual: 'Apply Manual Speed',
      observeDisabledHint: 'Manual writes are disabled in Observe mode',
      curveCpu: 'CPU Fan Curve',
      curveGpu: 'GPU Fan Curve',
      activeTag: 'Active',
      standbyTag: 'Saved',
      addPoint: 'Add Point',
      removePoint: 'Remove',
      responseTime: 'Ramp-up Response',
      loweringDelay: 'Cooldown Delay',
      highTempProtect: '92°C Emergency Full Speed',
      highTempDesc: 'Boost immediately to max RPM at or above 92°C',
      applyAndActivateCurve: 'Save & Enable Curve',
      applyCurve: 'Save Curve',
      reset: 'Reset',
      presets: { quiet: 'Quiet', balanced: 'Balanced', aggressive: 'Aggressive' },
      seconds: 's',
      gpuPower: {
        title: 'GPU Power Scaling (TGP / Dynamic Boost)',
        desc: 'Sets GPU power cap via WMI 0x22 and verifies readback via 0x21',
        minimum: 'Minimum TGP',
        medium: 'Custom TGP',
        maximum: 'Max + Dynamic Boost',
        readback: 'Readback',
        verified: 'Verified',
      },
      cpuPower: {
        title: 'CPU Power Limits (PL1 / PL2)',
        desc: 'Applies sustained (PL1) and burst (PL2) limits via WMI 0x29; reset restores BIOS defaults',
        pl1: 'PL1 Sustained Limit',
        pl2: 'PL2 Boost Limit',
        apply: 'Apply Limits',
        reset: 'Reset BIOS Default',
        conflictWarn: 'Conflicting tuning tools detected:',
      },
      batteryCare: {
        title: 'Battery Care (~80% Limit)',
        desc: 'Caps charging around 80% via HP BIOS 0x24 (shared with OMEN Gaming Hub)',
      },
      overdrive: {
        title: 'Display Overdrive',
        desc: 'Reduces panel ghosting on supported 165Hz+ OMEN displays',
      },
      hwInfoTitle: 'Hardware Status & Protections (Read-Only)',
      muxLabel: 'GPU Mux Mode',
      muxMap: { hybrid: 'Hybrid (MSHybrid)', discrete: 'Discrete Only', optimus: 'Optimus', unknown: 'Unavailable' },
      adapterLabel: 'Connected / Design Adapter',
      ocpOtpLabel: 'Protection Flags',
      chassisTempLabel: 'BIOS Chassis Temp',
      supportBadge: { supported: 'Supported', unsupported: 'Unsupported', preview: 'Preview' },
      oghCenterTitle: 'OMEN Gaming Hub Compatibility Center',
      oghCenterDesc: 'Scans HP OMEN services and detects external WMI mailbox contention.',
      rescanOgh: 'Rescan',
      oghServicesLabel: 'Running OGH Services',
      oghProcsLabel: 'Running OGH Processes',
      oghNone: 'No running OGH services or processes detected',
      oghOverridesLabel: 'External Overrides Detected',
      oghModeCards: {
        coexist: { name: 'Smart Coexist (Recommended)', desc: 'Avoids startup hijacking, slows WMI polling, and watches for OGH overrides' },
        observe: { name: 'Observe Only (OGH Control)', desc: 'Leaves all hardware control to OMEN Gaming Hub' },
        takeover: { name: 'Active Takeover', desc: '15s keepalive heartbeat; disable OGH fan control if using this mode' },
      },
      safetyTitle: 'Safety & Runtime Guards',
      safetyLabels: {
        restoreBiosOnExit: 'Restore BIOS Auto on Stop/Suspend',
        dryRunWrites: 'Dry-Run Mode (Trace without writes)',
        simulationMode: 'Force Preview Simulation Mode',
      },
      probeTitle: 'OMEN WMI Capability Matrix',
      copyDiag: 'Copy Diagnostics JSON',
      copiedDiag: 'Diagnostics JSON copied',
      traceTitle: 'Recent BIOS / WMI Command Trace',
      sidecarLogs: 'Sidecar Process Logs',
      emptyLogs: 'No command traces yet',
      probe: {
        category: 'WMI Status',
        swFanControl: 'SwFanControl',
        thermalPolicy: 'Thermal Policy',
        extremeSupport: 'Extreme / Unlock',
        adapterWatts: 'Design Adapter',
        fanCount: 'Fan Count',
        safeRange: 'Safe RPM Range',
        irSensor: 'IR Chassis Sensor',
      },
      traceCols: { op: 'Op', cmd: 'Cmd', payload: 'Payload', status: 'Status' },
      yes: 'Yes',
      no: 'No',
    },
    'ja-JP': {
      subtitle: 'HP OMEN WMI デュアルファン曲線・電力制御・OGH 共存センター',
      liveMode: 'OMEN WMI 実機',
      previewMode: 'プレビュー模擬',
      dryRunTag: 'ドライラン',
      observeTag: '監視のみ',
      restoreAuto: 'BIOS 自動に戻す',
      refresh: '更新',
      maxFanQuick: '最大冷却',
      maxFanActive: '最大冷却中',
      oghBadges: {
        notRunning: 'OGH 未稼働',
        coexist: 'OGH 共存',
        observe: 'OGH 監視のみ',
        takeover: '積極制御中',
        override: 'OGH 上書き検出',
      },
      banners: {
        overrideTitle: 'OMEN Gaming Hub がファン設定を上書きしました。「監視のみ」または「積極制御」を選択できます。',
        switchObserve: '監視のみへ切替',
        switchTakeover: '積極制御を有効化',
        observeInfo: '監視のみモード中：FanControl は読み取り専用で動作し、制御権は OMEN Gaming Hub に委ねます。',
        backCoexist: '共存モードへ戻す',
        dryRun: 'ドライラン保護中：WMI 書き込みは履歴のみ記録され実機には送信されません。',
        preview: 'OMEN SwFanControl WMI が未検出または模擬モード中です：全機能をプレビュー操作できます。',
      },
      tabs: {
        overview: '性能とファン',
        curves: 'ファン曲線',
        hardware: '電力とハードウェア',
        diagnostics: 'OGH 互換・診断',
      },
      kpi: {
        cpuTemp: 'CPU 温度',
        gpuTemp: 'GPU 温度',
        cpuFan: 'CPU ファン',
        gpuFan: 'GPU ファン',
        estimated: 'Level 推定',
        tachDirect: 'タコメーター直読',
        chassis: 'BIOS 筐体センサー',
      },
      modeTitle: 'サーマル・パフォーマンスモード',
      policyLabel: 'ポリシー版',
      modes: {
        quiet: { name: '静音 / クール', desc: '低騒音重視プロファイル' },
        balanced: { name: 'バランス', desc: '通常作業向け標準制御' },
        performance: { name: 'パフォーマンス', desc: '高出力と冷却余力を優先' },
        master: { name: 'カスタム制御', desc: 'FanControl の曲線・固定値で制御' },
      },
      quickTitle: '制御権と OGH 方針',
      strategyTitle: 'ファン制御権',
      strategies: { 'bios-auto': 'BIOS 自動', curve: 'カスタム曲線', manual: '固定 RPM' },
      maxFanTitle: '最大冷却 (Max Fan)',
      maxFanDesc: '即座に最大回転数で冷却します（終了・切替時に自動解除）',
      oghStrategyLabel: 'OGH 互換モード',
      oghStrategyHint: 'OGH 稼働中は「共存」または「監視のみ」を推奨します',
      oghShort: { coexist: '共存', observe: '監視のみ', takeover: '積極制御' },
      manualTitle: '手動目標 RPM',
      linkFans: 'CPU / GPU 連動',
      cpuFanLabel: 'CPU 目標 RPM',
      gpuFanLabel: 'GPU 目標 RPM',
      applyManual: '手動設定を適用',
      observeDisabledHint: '監視のみモードでは書き込みできません',
      curveCpu: 'CPU ファン曲線',
      curveGpu: 'GPU ファン曲線',
      activeTag: '適用中',
      standbyTag: '保存済み',
      addPoint: '点追加',
      removePoint: '点削除',
      responseTime: '昇速応答',
      loweringDelay: '減速ディレイ',
      highTempProtect: '92°C 過熱フル回転保護',
      highTempDesc: '92°C 以上で即座に最大回転へ引き上げます',
      applyAndActivateCurve: '保存して曲線適用',
      applyCurve: '曲線保存',
      reset: 'リセット',
      presets: { quiet: '静音', balanced: 'バランス', aggressive: '積極' },
      seconds: '秒',
      gpuPower: {
        title: 'GPU 電力制御 (TGP / Dynamic Boost)',
        desc: 'WMI 0x22 で電力上限を切り替え 0x21 で検証します',
        minimum: '最小 TGP',
        medium: 'カスタム TGP',
        maximum: '最大 + Dynamic Boost',
        readback: '読み戻し',
        verified: '検証済み',
      },
      cpuPower: {
        title: 'CPU 電力制限 (PL1 / PL2)',
        desc: 'WMI 0x29 で持続(PL1)・瞬間(PL2)電力を制限します',
        pl1: 'PL1 持続上限',
        pl2: 'PL2 ブースト上限',
        apply: '制限を適用',
        reset: 'BIOS 既定に戻す',
        conflictWarn: '競合ツールを検出：',
      },
      batteryCare: {
        title: 'バッテリー保護 (80% 上限)',
        desc: '充電上限を約 80% に抑えて劣化を軽減します',
      },
      overdrive: {
        title: 'Display Overdrive',
        desc: '165Hz+ 対応パネルの応答速度を最適化します',
      },
      hwInfoTitle: 'ハードウェア接続・保護状態（読み取り専用）',
      muxLabel: 'GPU MUX モード',
      muxMap: { hybrid: 'ハイブリッド', discrete: 'dGPU 直結', optimus: 'Optimus', unknown: '未検出' },
      adapterLabel: '接続 / 定格 AC アダプタ',
      ocpOtpLabel: '保護フラグ',
      chassisTempLabel: 'BIOS 筐体温度',
      supportBadge: { supported: '対応', unsupported: '非対応', preview: '模擬対応' },
      oghCenterTitle: 'OMEN Gaming Hub 互換センター',
      oghCenterDesc: 'OGH サービスと WMI 競合を検出し、制御方針を切り替えます。',
      rescanOgh: '再スキャン',
      oghServicesLabel: '稼働中 OGH サービス',
      oghProcsLabel: '稼働中 OGH プロセス',
      oghNone: '稼働中の OGH は検出されていません',
      oghOverridesLabel: '外部上書き回数',
      oghModeCards: {
        coexist: { name: 'スマート共存（推奨）', desc: '起動時の競合を避け、外部上書きを監視します' },
        observe: { name: '監視のみ（OGH 優先）', desc: 'すべての制御を OMEN Gaming Hub に委ねます' },
        takeover: { name: '積極制御（定期維持）', desc: '15秒間隔でファン制御を維持します' },
      },
      safetyTitle: '安全保護・動作ポリシー',
      safetyLabels: {
        restoreBiosOnExit: '終了・スリープ時に BIOS 自動へ復元',
        dryRunWrites: 'ドライランモード（ログのみ）',
        simulationMode: '強制模擬プレビューモード',
      },
      probeTitle: 'OMEN WMI 機能プローブ',
      copyDiag: '診断 JSON コピー',
      copiedDiag: '診断情報をコピーしました',
      traceTitle: '直近の BIOS / WMI コマンド履歴',
      sidecarLogs: 'サイドカーログ',
      emptyLogs: 'コマンド履歴はまだありません',
      probe: {
        category: 'WMI 状態',
        swFanControl: 'SwFanControl',
        thermalPolicy: 'ポリシー版',
        extremeSupport: 'Extreme 対応',
        adapterWatts: '定格 AC',
        fanCount: 'ファン数',
        safeRange: '安全 RPM 範囲',
        irSensor: 'IR センサー',
      },
      traceCols: { op: '操作', cmd: 'Cmd', payload: 'データ', status: '結果' },
      yes: '対応',
      no: '非対応',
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
            h('line', { x1: PAD_L, y1: y, x2: SVG_W - PAD_R, y2: y, stroke: 'currentColor', strokeOpacity: 0.12, strokeDasharray: '3 3' }),
            h('text', { x: PAD_L - 6, y: y + 3, textAnchor: 'end', fontSize: 10, fill: 'currentColor', fillOpacity: 0.58 }, String(val))
          );
        }),
        tempTicks.map(function (val) {
          var x = tempToX(val);
          return h('g', { key: 't-' + val },
            h('line', { x1: x, y1: PAD_T, x2: x, y2: SVG_H - PAD_B, stroke: 'currentColor', strokeOpacity: 0.1, strokeDasharray: '3 3' }),
            h('text', { x: x, y: SVG_H - 10, textAnchor: 'middle', fontSize: 10, fill: 'currentColor', fillOpacity: 0.58 }, val + '°C')
          );
        }),
        areaPath && h('path', { d: areaPath, fill: accent, fillOpacity: 0.14 }),
        polyPoints && h('polyline', {
          points: polyPoints, fill: 'none', stroke: accent, strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round',
        }),
        curX !== null && curY !== null && h('g', null,
          h('line', { x1: curX, y1: PAD_T, x2: curX, y2: SVG_H - PAD_B, stroke: '#10b981', strokeWidth: 1.5, strokeDasharray: '4 3', strokeOpacity: 0.85 }),
          h('circle', { cx: curX, cy: curY, r: 4.5, fill: '#10b981', stroke: 'var(--card)', strokeWidth: 1.5 })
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
                if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
                setDragIdx(idx);
              },
            }),
            isDragging && h('text', {
              x: cx, y: Math.max(12, cy - 12), textAnchor: 'middle', fontSize: 10.5, fontWeight: 700, fill: 'currentColor',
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

    var cpuPowerDraftState = React.useState(null);
    var cpuPowerDraft = cpuPowerDraftState[0];
    var setCpuPowerDraft = cpuPowerDraftState[1];

    var busyState = React.useState('');
    var pendingMethod = busyState[0];
    var setPendingMethod = busyState[1];

    var sidecarLogsState = React.useState([]);
    var sidecarLogs = sidecarLogsState[0];
    var setSidecarLogs = sidecarLogsState[1];

    function syncDrafts(next) {
      if (!next) return;
      setManualDraft(function (prev) { return prev || Object.assign({}, next.manual); });
      setCurveDraft(function (prev) {
        if (prev) return prev;
        return {
          cpu: Object.assign({}, next.curves.cpu, { points: next.curves.cpu.points.slice() }),
          gpu: Object.assign({}, next.curves.gpu, { points: next.curves.gpu.points.slice() }),
        };
      });
      if (next.hardwareControls && next.hardwareControls.cpuPower) {
        setCpuPowerDraft(function (prev) {
          return prev || {
            pl1Watts: next.hardwareControls.cpuPower.pl1Watts || 55,
            pl2Watts: next.hardwareControls.cpuPower.pl2Watts || 75,
          };
        });
      }
    }

    var loadStatus = React.useCallback(function () {
      return host.invoke('get-status').then(function (res) {
        setStatus(res);
        syncDrafts(res);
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
      }, 2500);
      return function () {
        unsub();
        window.clearInterval(timer);
      };
    }, [host, loadStatus]);

    React.useEffect(function () {
      if (activeTab === 'diagnostics') {
        void host.getLogs().then(setSidecarLogs).catch(function () {});
      }
    }, [activeTab, host]);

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
          if (res.hardwareControls && res.hardwareControls.cpuPower) {
            setCpuPowerDraft({
              pl1Watts: res.hardwareControls.cpuPower.pl1Watts || 55,
              pl2Watts: res.hardwareControls.cpuPower.pl2Watts || 75,
            });
          }
        }
        return res;
      }).catch(function (err) {
        host.toast.error(err && err.message ? err.message : String(err));
      }).finally(function () {
        setPendingMethod('');
      });
    }

    if (!status) {
      return h(ui.Card, { padding: 'lg' }, t.subtitle + ' ...');
    }

    var minRpm = status.minFanRpm || 1200;
    var maxRpm = status.maxFanRpm || 6000;
    var isLive = status.hardwareMode === 'live';
    var manual = manualDraft || status.manual || { cpuRpm: 2800, gpuRpm: 2600, linked: true };
    var curves = curveDraft || status.curves;
    var safety = status.safety || {};
    var ogh = status.oghCompat || { mode: 'coexist', services: [], processes: [], externalTuningTools: [] };
    var hwCtrl = status.hardwareControls || {};
    var gpuPower = hwCtrl.gpuPower || { supported: false, level: 'medium' };
    var cpuPower = hwCtrl.cpuPower || { supported: false, pl1Watts: 55, pl2Watts: 75, minWatts: 15, maxWatts: 180 };
    var cpuPowerEdit = cpuPowerDraft || { pl1Watts: cpuPower.pl1Watts || 55, pl2Watts: cpuPower.pl2Watts || 75 };
    var isObserveMode = ogh.mode === 'observe';
    var hasBusy = Boolean(pendingMethod);

    var oghChipLabel = t.oghBadges.notRunning;
    var oghChipTone = 'default';
    if (ogh.overrideDetected) {
      oghChipLabel = t.oghBadges.override;
      oghChipTone = 'warning';
    } else if (isObserveMode) {
      oghChipLabel = t.oghBadges.observe;
      oghChipTone = 'info';
    } else if (ogh.mode === 'takeover') {
      oghChipLabel = t.oghBadges.takeover;
      oghChipTone = 'warning';
    } else if (ogh.running) {
      oghChipLabel = t.oghBadges.coexist;
      oghChipTone = 'info';
    }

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

    function supportTag(supported) {
      if (!isLive) return h(ui.Badge, { variant: 'info' }, t.supportBadge.preview);
      return h(ui.Badge, { variant: supported ? 'success' : 'default' },
        supported ? t.supportBadge.supported : t.supportBadge.unsupported);
    }

    var cpuLoadPct = Math.round(clamp((status.cpuRpm - minRpm) / Math.max(100, maxRpm - minRpm), 0, 1) * 100);
    var gpuLoadPct = Math.round(clamp((status.gpuRpm - minRpm) / Math.max(100, maxRpm - minRpm), 0, 1) * 100);

    function renderBanner() {
      if (ogh.overrideDetected) {
        return h('div', { className: 'omen-banner' },
          h('div', { className: 'omen-banner-left' },
            h(icons.alertTriangle, { size: 16 }),
            h('span', null, ogh.lastOverrideMessage || t.banners.overrideTitle)
          ),
          h('div', { className: 'omen-banner-actions' },
            h(ui.Button, {
              variant: 'outline', size: 'sm', disabled: hasBusy,
              onClick: function () { void runMethod('set-ogh-mode', { mode: 'observe' }, true); },
            }, t.banners.switchObserve),
            h(ui.Button, {
              variant: 'primary', size: 'sm', disabled: hasBusy,
              onClick: function () { void runMethod('set-ogh-mode', { mode: 'takeover' }, true); },
            }, t.banners.switchTakeover)
          )
        );
      }
      if (isObserveMode) {
        return h('div', { className: 'omen-banner', 'data-tone': 'info' },
          h('div', { className: 'omen-banner-left' },
            h(icons.shield, { size: 16 }),
            h('span', null, t.banners.observeInfo)
          ),
          h('div', { className: 'omen-banner-actions' },
            h(ui.Button, {
              variant: 'outline', size: 'sm', disabled: hasBusy,
              onClick: function () { void runMethod('set-ogh-mode', { mode: 'coexist' }, true); },
            }, t.banners.backCoexist)
          )
        );
      }
      if (safety.dryRunWrites || !isLive) {
        return h('div', { className: 'omen-banner', 'data-tone': safety.dryRunWrites ? 'info' : 'warning' },
          h('div', { className: 'omen-banner-left' },
            h(icons.info, { size: 16 }),
            h('span', null, safety.dryRunWrites ? t.banners.dryRun : t.banners.preview)
          )
        );
      }
      return null;
    }

    function renderCurveCard(target, label, accentColor) {
      var curve = curves[target] || { points: [], responseTime: 2, loweringDelay: 5, highTemperatureProtection: true };
      var curTemp = target === 'cpu' ? status.cpuTemp : status.gpuTemp;
      var activeCurve = status.controlActive && status.controlMode === 'curve';
      var sortedPts = (curve.points || []).slice().sort(function (a, b) { return a.temperature - b.temperature; });

      return h(ui.Card, { key: target, padding: 'md', className: 'omen-stack' },
        h('div', { className: 'omen-card-head' },
          h('div', { className: 'omen-title-row' },
            h(icons.fan, { size: 15 }),
            h('span', { className: 'omen-row-title' }, label),
            h(ui.Badge, { variant: activeCurve ? 'success' : 'default' },
              activeCurve ? t.activeTag : t.standbyTag)
          ),
          h('div', { className: 'omen-btn-group' },
            ['quiet', 'balanced', 'aggressive'].map(function (presetKey) {
              return h(ui.Button, {
                key: presetKey,
                variant: 'ghost',
                size: 'sm',
                disabled: hasBusy,
                onClick: function () { void runMethod('reset-fan-curve', { target: target, preset: presetKey }, true); },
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
          disabled: hasBusy,
          onChange: function (pts) { updateCurveField(target, 'points', pts); },
        }),

        h('div', { className: 'omen-curve-chips' },
          sortedPts.map(function (pt, idx) {
            return h('span', { key: idx, className: 'omen-pt-chip' },
              Math.round(pt.temperature) + '°C → ' + Math.round(pt.rpm));
          })
        ),

        h('div', { className: 'omen-card-head' },
          h('div', { className: 'omen-btn-group' },
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              icon: h(icons.plus, { size: 14 }),
              disabled: hasBusy || curve.points.length >= 9,
              onClick: function () {
                var midT = 62;
                while (sortedPts.some(function (p) { return Math.abs(p.temperature - midT) <= 3; }) && midT < 94) {
                  midT += 4;
                }
                var midR = interpRpm(sortedPts, midT, minRpm);
                updateCurveField(target, 'points', sortedPts.concat([{ temperature: midT, rpm: midR }]));
              },
            }, t.addPoint),
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              icon: h(icons.trash, { size: 14 }),
              disabled: hasBusy || curve.points.length <= 2,
              onClick: function () {
                if (sortedPts.length <= 2) return;
                var nextPts = sortedPts.slice();
                nextPts.splice(nextPts.length - 2, 1);
                updateCurveField(target, 'points', nextPts);
              },
            }, t.removePoint)
          ),
          h('span', { className: 'omen-kpi-meta omen-mono' }, sortedPts.length + ' pts')
        ),

        h('div', { className: 'omen-curve-options' },
          h(ui.NumberInput, {
            label: t.responseTime,
            value: curve.responseTime,
            min: 0, max: 60, step: 1, suffix: t.seconds,
            disabled: hasBusy,
            onChange: function (val) { updateCurveField(target, 'responseTime', val); },
          }),
          h(ui.NumberInput, {
            label: t.loweringDelay,
            value: curve.loweringDelay,
            min: 0, max: 300, step: 1, suffix: t.seconds,
            disabled: hasBusy,
            onChange: function (val) { updateCurveField(target, 'loweringDelay', val); },
          })
        ),

        h('div', { className: 'omen-control-row' },
          h('div', null,
            h('div', { className: 'omen-row-title' }, t.highTempProtect),
            h('div', { className: 'omen-row-desc' }, t.highTempDesc)
          ),
          h(ui.ToggleSwitch, {
            enabled: curve.highTemperatureProtection !== false,
            disabled: hasBusy,
            size: 'sm',
            color: 'blue',
            onChange: function (val) { updateCurveField(target, 'highTemperatureProtection', val); },
          })
        ),

        h('div', { className: 'omen-footer-row' },
          h(ui.Button, {
            variant: 'outline', size: 'sm',
            disabled: hasBusy,
            onClick: function () { void runMethod('reset-fan-curve', { target: target, preset: 'balanced' }, true); },
          }, t.reset),
          h(ui.Button, {
            variant: 'primary', size: 'sm',
            loading: pendingMethod === 'set-fan-curve',
            disabled: hasBusy || isObserveMode,
            onClick: function () {
              void runMethod('set-fan-curve', { target: target, curve: curve }, true).then(function () {
                if (status.controlMode !== 'curve') {
                  return runMethod('set-control-mode', { mode: 'curve' }, true);
                }
              });
            },
          }, activeCurve ? t.applyCurve : t.applyAndActivateCurve)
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
            h('div', { className: 'omen-brand-text' },
              h('div', { className: 'omen-title-row' },
                h('h2', { className: 'omen-title' }, 'HP OMEN'),
                h(ui.Badge, { variant: 'default' }, 'v' + (status.pluginVersion || '1.1.0')),
                h(ui.Badge, { variant: isLive ? 'success' : 'warning' }, isLive ? t.liveMode : t.previewMode),
                safety.dryRunWrites && h(ui.Badge, { variant: 'info' }, t.dryRunTag),
                isObserveMode && h(ui.Badge, { variant: 'info' }, t.observeTag)
              ),
              h('p', { className: 'omen-subtitle' }, t.subtitle),
              h('div', { className: 'omen-meta-chips' },
                h('button', {
                  type: 'button',
                  className: 'omen-chip-btn',
                  'data-tone': oghChipTone,
                  onClick: function () { setActiveTab('diagnostics'); },
                }, h(icons.shield, { size: 12 }), oghChipLabel),
                hwCtrl.gpuMuxMode && hwCtrl.gpuMuxMode !== 'unknown' && h('span', { className: 'omen-chip-btn' },
                  t.muxMap[hwCtrl.gpuMuxMode] || hwCtrl.gpuMuxMode),
                (hwCtrl.adapterConnectedWatts || (status.wmiProbe && status.wmiProbe.adapterWatts)) ? h('span', { className: 'omen-chip-btn' },
                  h(icons.plug, { size: 12 }), (hwCtrl.adapterConnectedWatts || status.wmiProbe.adapterWatts) + ' W') : null
              )
            )
          ),
          h('div', { className: 'omen-hero-actions' },
            h(ui.Button, {
              variant: status.maxFan ? 'primary' : 'outline',
              size: 'sm',
              icon: h(icons.flame, { size: 14 }),
              loading: pendingMethod === 'set-max-fan',
              disabled: hasBusy || isObserveMode,
              onClick: function () { void runMethod('set-max-fan', { enabled: !status.maxFan }, false); },
            }, status.maxFan ? t.maxFanActive : t.maxFanQuick),
            h(ui.Button, {
              variant: 'outline',
              size: 'sm',
              icon: h(icons.rotateCcw, { size: 14 }),
              loading: pendingMethod === 'restore-auto',
              disabled: hasBusy || isObserveMode,
              onClick: function () { void runMethod('restore-auto', {}, true); },
            }, t.restoreAuto),
            h(ui.Button, {
              variant: 'outline',
              size: 'sm',
              icon: h(icons.refreshCw, { size: 14 }),
              loading: pendingMethod === 'refresh-hardware',
              disabled: hasBusy,
              onClick: function () { void runMethod('refresh-hardware', {}, true); },
            }, t.refresh)
          )
        )
      ),

      renderBanner(),

      h('div', { className: 'omen-kpi-grid' },
        h(ui.Card, { padding: 'md', className: 'omen-kpi-card' },
          h('div', { className: 'omen-kpi-top' },
            h('span', { className: 'omen-kpi-label' }, h(icons.cpu, { size: 14 }), t.kpi.cpuTemp),
            status.cpuPowerWatts > 0 && h('span', null, status.cpuPowerWatts.toFixed(1) + ' W')
          ),
          h('div', { className: 'omen-kpi-value-row' },
            h('div', null,
              h('span', { className: 'omen-kpi-value' }, Math.round(status.cpuTemp || 0)),
              h('span', { className: 'omen-kpi-unit' }, '°C')
            )
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill', style: { width: clamp(status.cpuTemp, 0, 100) + '%', backgroundColor: tempBarColor(status.cpuTemp) } })
          ),
          h('div', { className: 'omen-kpi-meta' }, status.cpuModel || 'CPU')
        ),

        h(ui.Card, { padding: 'md', className: 'omen-kpi-card' },
          h('div', { className: 'omen-kpi-top' },
            h('span', { className: 'omen-kpi-label' }, h(icons.thermometer, { size: 14 }), t.kpi.gpuTemp),
            status.gpuPowerWatts > 0 && h('span', null, status.gpuPowerWatts.toFixed(1) + ' W')
          ),
          h('div', { className: 'omen-kpi-value-row' },
            h('div', null,
              h('span', { className: 'omen-kpi-value' }, Math.round(status.gpuTemp || 0)),
              h('span', { className: 'omen-kpi-unit' }, '°C')
            )
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill', style: { width: clamp(status.gpuTemp, 0, 100) + '%', backgroundColor: tempBarColor(status.gpuTemp) } })
          ),
          h('div', { className: 'omen-kpi-meta' }, status.gpuModel || 'GPU')
        ),

        h(ui.Card, { padding: 'md', className: 'omen-kpi-card' },
          h('div', { className: 'omen-kpi-top' },
            h('span', { className: 'omen-kpi-label' },
              h(icons.fan, { size: 14, className: status.cpuRpm > 0 ? 'omen-spin' : '' }),
              t.kpi.cpuFan
            ),
            h('span', null, cpuLoadPct + '%')
          ),
          h('div', { className: 'omen-kpi-value-row' },
            h('div', null,
              h('span', { className: 'omen-kpi-value' }, Math.round(status.cpuRpm || 0)),
              h('span', { className: 'omen-kpi-unit' }, 'RPM')
            ),
            h(ui.Badge, { variant: 'default' }, 'L' + (status.cpuLevel || 0))
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill', style: { width: cpuLoadPct + '%' } })
          ),
          h('div', { className: 'omen-kpi-meta' }, t.strategies[status.controlMode] || status.controlMode)
        ),

        h(ui.Card, { padding: 'md', className: 'omen-kpi-card' },
          h('div', { className: 'omen-kpi-top' },
            h('span', { className: 'omen-kpi-label' },
              h(icons.fan, { size: 14, className: status.gpuRpm > 0 ? 'omen-spin' : '' }),
              t.kpi.gpuFan
            ),
            h('span', null, gpuLoadPct + '%')
          ),
          h('div', { className: 'omen-kpi-value-row' },
            h('div', null,
              h('span', { className: 'omen-kpi-value' }, Math.round(status.gpuRpm || 0)),
              h('span', { className: 'omen-kpi-unit' }, 'RPM')
            ),
            h(ui.Badge, { variant: 'default' }, 'L' + (status.gpuLevel || 0))
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill', style: { width: gpuLoadPct + '%' } })
          ),
          h('div', { className: 'omen-kpi-meta' },
            status.maxFan ? t.maxFanActive : (status.rpmEstimated ? t.kpi.estimated : t.kpi.tachDirect)
          )
        )
      ),

      h('div', { className: 'omen-tabs', role: 'tablist' },
        [
          { id: 'overview', icon: icons.zap, label: t.tabs.overview },
          { id: 'curves', icon: icons.sliders, label: t.tabs.curves },
          { id: 'hardware', icon: icons.gauge, label: t.tabs.hardware },
          { id: 'diagnostics', icon: icons.wrench, label: t.tabs.diagnostics },
        ].map(function (item) {
          return h('button', {
            key: item.id,
            type: 'button',
            role: 'tab',
            className: 'omen-tab',
            'data-active': activeTab === item.id ? 'true' : 'false',
            onClick: function () { setActiveTab(item.id); },
          }, h(item.icon, { size: 15 }), h('span', null, item.label));
        })
      ),

      activeTab === 'overview' && h('div', { className: 'omen-stack' },
        h(ui.Card, { padding: 'md', className: 'omen-stack' },
          h('div', { className: 'omen-card-head' },
            h('span', { className: 'omen-card-title' }, t.modeTitle),
            h('div', { className: 'omen-btn-group' },
              h(ui.Badge, { variant: 'default' },
                t.policyLabel + ' V' + ((status.wmiProbe && status.wmiProbe.thermalPolicyVersion) || 0)),
              h(ui.Badge, { variant: status.thermalMode === 'master' ? 'warning' : 'info' },
                (t.modes[status.thermalMode] && t.modes[status.thermalMode].name) || status.thermalMode)
            )
          ),
          h('div', { className: 'omen-mode-grid' },
            modeCards.map(function (m) {
              var info = t.modes[m.key];
              return h('button', {
                key: m.key,
                type: 'button',
                className: 'omen-mode-btn',
                'data-active': status.thermalMode === m.key ? 'true' : 'false',
                disabled: hasBusy || isObserveMode,
                onClick: function () { void runMethod('set-thermal-mode', { mode: m.key }, true); },
              },
                h('div', { className: 'omen-mode-head' },
                  h('span', null, info.name),
                  h(m.icon, { size: 15 })
                ),
                h('div', { className: 'omen-mode-desc' }, info.desc)
              );
            })
          )
        ),

        h('div', { className: 'omen-split-grid' },
          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-title' }, t.quickTitle),
            h('div', { className: 'omen-control-row' },
              h('div', { className: 'omen-row-title' }, t.strategyTitle),
              h('div', { className: 'omen-segmented', style: { flex: '1 1 220px' } },
                ['bios-auto', 'curve', 'manual'].map(function (strat) {
                  return h('button', {
                    key: strat,
                    type: 'button',
                    className: 'omen-seg-btn',
                    'data-active': status.controlMode === strat ? 'true' : 'false',
                    disabled: hasBusy || isObserveMode,
                    onClick: function () { void runMethod('set-control-mode', { mode: strat }, true); },
                  }, t.strategies[strat]);
                })
              )
            ),
            h('div', { className: 'omen-control-row' },
              h('div', { style: { flex: '1 1 180px' } },
                h('div', { className: 'omen-row-title' }, t.maxFanTitle),
                h('div', { className: 'omen-row-desc' }, t.maxFanDesc)
              ),
              h(ui.ToggleSwitch, {
                enabled: Boolean(status.maxFan),
                loading: pendingMethod === 'set-max-fan',
                disabled: hasBusy || isObserveMode,
                size: 'sm',
                color: 'blue',
                onChange: function (enabled) { void runMethod('set-max-fan', { enabled: enabled }, false); },
              })
            ),
            h('div', { className: 'omen-control-row' },
              h('div', { style: { flex: '1 1 180px' } },
                h('div', { className: 'omen-row-title' }, t.oghStrategyLabel),
                h('div', { className: 'omen-row-desc' }, t.oghStrategyHint)
              ),
              h('div', { className: 'omen-select-wrap' },
                h(ui.Select, {
                  value: ogh.mode || 'coexist',
                  disabled: hasBusy,
                  size: 'sm',
                  options: [
                    { value: 'coexist', label: t.oghShort.coexist },
                    { value: 'observe', label: t.oghShort.observe },
                    { value: 'takeover', label: t.oghShort.takeover },
                  ],
                  onChange: function (val) { void runMethod('set-ogh-mode', { mode: String(val) }, true); },
                })
              )
            )
          ),

          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-head' },
              h('span', { className: 'omen-card-title' }, t.manualTitle),
              h('label', { className: 'omen-toggle-label' },
                h('span', null, t.linkFans),
                h(ui.ToggleSwitch, {
                  enabled: Boolean(manual.linked),
                  disabled: isObserveMode,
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
                min: minRpm, max: maxRpm, step: 100, showValue: false,
                disabled: isObserveMode,
                onChange: function (val) {
                  setManualDraft(Object.assign({}, manual, { cpuRpm: val, gpuRpm: manual.linked ? val : manual.gpuRpm }));
                },
              }),
              h(ui.NumberInput, {
                value: manual.cpuRpm,
                min: minRpm, max: maxRpm, step: 100, suffix: 'RPM',
                disabled: isObserveMode,
                onChange: function (val) {
                  setManualDraft(Object.assign({}, manual, { cpuRpm: val, gpuRpm: manual.linked ? val : manual.gpuRpm }));
                },
              })
            ),

            h('div', { className: 'omen-slider-row' },
              h(ui.Slider, {
                label: t.gpuFanLabel,
                value: manual.linked ? manual.cpuRpm : manual.gpuRpm,
                min: minRpm, max: maxRpm, step: 100, showValue: false,
                disabled: isObserveMode || Boolean(manual.linked),
                onChange: function (val) { setManualDraft(Object.assign({}, manual, { gpuRpm: val })); },
              }),
              h(ui.NumberInput, {
                value: manual.linked ? manual.cpuRpm : manual.gpuRpm,
                min: minRpm, max: maxRpm, step: 100, suffix: 'RPM',
                disabled: isObserveMode || Boolean(manual.linked),
                onChange: function (val) { setManualDraft(Object.assign({}, manual, { gpuRpm: val })); },
              })
            ),

            h('div', { className: 'omen-footer-row' },
              h('div', { className: 'omen-btn-group' },
                [0.3, 0.55, 0.75, 1].map(function (pct) {
                  var targetRpm = Math.round((minRpm + (maxRpm - minRpm) * pct) / 100) * 100;
                  return h(ui.Button, {
                    key: pct, variant: 'outline', size: 'sm', disabled: isObserveMode,
                    onClick: function () { setManualDraft(Object.assign({}, manual, { cpuRpm: targetRpm, gpuRpm: targetRpm })); },
                  }, Math.round(pct * 100) + '%');
                })
              ),
              h(ui.Button, {
                variant: 'primary', size: 'sm',
                loading: pendingMethod === 'set-manual-fan',
                disabled: hasBusy || isObserveMode,
                onClick: function () { void runMethod('set-manual-fan', manual, true); },
              }, t.applyManual)
            ),
            isObserveMode && h('div', { className: 'omen-card-desc' }, t.observeDisabledHint)
          )
        )
      ),

      activeTab === 'curves' && h('div', { className: 'omen-curve-grid' },
        renderCurveCard('cpu', t.curveCpu, '#3b82f6'),
        renderCurveCard('gpu', t.curveGpu, '#8b5cf6')
      ),

      activeTab === 'hardware' && h('div', { className: 'omen-stack' },
        h('div', { className: 'omen-split-grid' },
          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-head' },
              h('span', { className: 'omen-card-title' }, h(icons.flame, { size: 15 }), t.gpuPower.title),
              supportTag(gpuPower.supported)
            ),
            h('div', { className: 'omen-card-desc' }, t.gpuPower.desc),
            h('div', { className: 'omen-segmented' },
              [
                { key: 'minimum', label: t.gpuPower.minimum },
                { key: 'medium', label: t.gpuPower.medium },
                { key: 'maximum', label: t.gpuPower.maximum },
              ].map(function (opt) {
                return h('button', {
                  key: opt.key,
                  type: 'button',
                  className: 'omen-seg-btn',
                  'data-active': gpuPower.level === opt.key ? 'true' : 'false',
                  disabled: hasBusy || isObserveMode || (isLive && !gpuPower.supported),
                  onClick: function () { void runMethod('set-gpu-power', { level: opt.key }, true); },
                }, opt.label);
              })
            ),
            h('div', { className: 'omen-pill-list' },
              h(ui.Badge, { variant: 'default' }, 'cTGP: ' + (gpuPower.customTgp ? '1' : '0')),
              h(ui.Badge, { variant: 'default' }, 'PPAB: ' + (gpuPower.ppabLevel || 0)),
              h(ui.Badge, { variant: 'default' }, 'DState: ' + (gpuPower.dState || 0)),
              gpuPower.verified && h(ui.Badge, { variant: 'success' }, t.gpuPower.verified)
            )
          ),

          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-head' },
              h('span', { className: 'omen-card-title' }, h(icons.cpu, { size: 15 }), t.cpuPower.title),
              supportTag(cpuPower.supported)
            ),
            h('div', { className: 'omen-card-desc' }, t.cpuPower.desc),
            ogh.externalTuningTools && ogh.externalTuningTools.length > 0 && h('div', { className: 'omen-banner' },
              h('div', { className: 'omen-banner-left' },
                h(icons.alertTriangle, { size: 15 }),
                h('span', null, t.cpuPower.conflictWarn + ' ' + ogh.externalTuningTools.join(', '))
              )
            ),
            h('div', { className: 'omen-slider-row' },
              h(ui.Slider, {
                label: t.cpuPower.pl1,
                value: cpuPowerEdit.pl1Watts,
                min: cpuPower.minWatts || 15, max: cpuPower.maxWatts || 180, step: 5, suffix: 'W',
                disabled: isObserveMode || (isLive && !cpuPower.supported),
                onChange: function (v) {
                  setCpuPowerDraft({ pl1Watts: v, pl2Watts: Math.max(v, cpuPowerEdit.pl2Watts) });
                },
              }),
              h(ui.NumberInput, {
                value: cpuPowerEdit.pl1Watts,
                min: cpuPower.minWatts || 15, max: cpuPower.maxWatts || 180, step: 5, suffix: 'W',
                disabled: isObserveMode || (isLive && !cpuPower.supported),
                onChange: function (v) {
                  setCpuPowerDraft({ pl1Watts: v, pl2Watts: Math.max(v, cpuPowerEdit.pl2Watts) });
                },
              })
            ),
            h('div', { className: 'omen-slider-row' },
              h(ui.Slider, {
                label: t.cpuPower.pl2,
                value: cpuPowerEdit.pl2Watts,
                min: cpuPowerEdit.pl1Watts, max: cpuPower.maxWatts || 180, step: 5, suffix: 'W',
                disabled: isObserveMode || (isLive && !cpuPower.supported),
                onChange: function (v) {
                  setCpuPowerDraft({ pl1Watts: cpuPowerEdit.pl1Watts, pl2Watts: v });
                },
              }),
              h(ui.NumberInput, {
                value: cpuPowerEdit.pl2Watts,
                min: cpuPowerEdit.pl1Watts, max: cpuPower.maxWatts || 180, step: 5, suffix: 'W',
                disabled: isObserveMode || (isLive && !cpuPower.supported),
                onChange: function (v) {
                  setCpuPowerDraft({ pl1Watts: cpuPowerEdit.pl1Watts, pl2Watts: v });
                },
              })
            ),
            h('div', { className: 'omen-footer-row' },
              h(ui.Button, {
                variant: 'outline', size: 'sm',
                loading: pendingMethod === 'reset-cpu-power',
                disabled: hasBusy || isObserveMode || (isLive && !cpuPower.supported),
                onClick: function () { void runMethod('reset-cpu-power', {}, true); },
              }, t.cpuPower.reset),
              h(ui.Button, {
                variant: 'primary', size: 'sm',
                loading: pendingMethod === 'set-cpu-power',
                disabled: hasBusy || isObserveMode || (isLive && !cpuPower.supported),
                onClick: function () { void runMethod('set-cpu-power', cpuPowerEdit, true); },
              }, t.cpuPower.apply)
            )
          ),

          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-head' },
              h('span', { className: 'omen-card-title' }, h(icons.battery, { size: 15 }), t.batteryCare.title),
              supportTag(hwCtrl.batteryCare && hwCtrl.batteryCare.supported)
            ),
            h('div', { className: 'omen-control-row' },
              h('div', { className: 'omen-row-desc', style: { flex: '1 1 200px' } }, t.batteryCare.desc),
              h(ui.ToggleSwitch, {
                enabled: Boolean(hwCtrl.batteryCare && hwCtrl.batteryCare.enabled),
                loading: pendingMethod === 'set-battery-care',
                disabled: hasBusy || isObserveMode || (isLive && !(hwCtrl.batteryCare && hwCtrl.batteryCare.supported)),
                size: 'sm', color: 'blue',
                onChange: function (val) { void runMethod('set-battery-care', { enabled: val }, false); },
              })
            )
          ),

          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-head' },
              h('span', { className: 'omen-card-title' }, h(icons.monitor, { size: 15 }), t.overdrive.title),
              supportTag(hwCtrl.displayOverdrive && hwCtrl.displayOverdrive.supported)
            ),
            h('div', { className: 'omen-control-row' },
              h('div', { className: 'omen-row-desc', style: { flex: '1 1 200px' } }, t.overdrive.desc),
              h(ui.ToggleSwitch, {
                enabled: Boolean(hwCtrl.displayOverdrive && hwCtrl.displayOverdrive.enabled),
                loading: pendingMethod === 'set-display-overdrive',
                disabled: hasBusy || isObserveMode || (isLive && !(hwCtrl.displayOverdrive && hwCtrl.displayOverdrive.supported)),
                size: 'sm', color: 'blue',
                onChange: function (val) { void runMethod('set-display-overdrive', { enabled: val }, false); },
              })
            )
          )
        ),

        h(ui.Card, { padding: 'md', className: 'omen-stack' },
          h('div', { className: 'omen-card-title' }, h(icons.activity, { size: 15 }), t.hwInfoTitle),
          h('div', { className: 'omen-probe-grid' },
            [
              { label: t.muxLabel, val: t.muxMap[hwCtrl.gpuMuxMode] || hwCtrl.gpuMuxMode || '-' },
              {
                label: t.adapterLabel,
                val: (hwCtrl.adapterConnectedWatts ? hwCtrl.adapterConnectedWatts + 'W' : '-') +
                  ' / ' + ((status.wmiProbe && status.wmiProbe.adapterWatts) ? status.wmiProbe.adapterWatts + 'W' : '-'),
              },
              {
                label: t.ocpOtpLabel,
                val: (status.wmiProbe && (status.wmiProbe.ocpActive || status.wmiProbe.otpActive))
                  ? ((status.wmiProbe.ocpActive ? 'OCP ' : '') + (status.wmiProbe.otpActive ? 'OTP' : ''))
                  : 'OK',
              },
              {
                label: t.chassisTempLabel,
                val: hwCtrl.chassisTemp > 0 ? Math.round(hwCtrl.chassisTemp) + ' °C' : '-',
              },
            ].map(function (cell) {
              return h('div', { key: cell.label, className: 'omen-probe-cell' },
                h('div', { className: 'omen-probe-label' }, cell.label),
                h('div', { className: 'omen-probe-val' }, cell.val)
              );
            })
          )
        )
      ),

      activeTab === 'diagnostics' && h('div', { className: 'omen-stack' },
        h(ui.Card, { padding: 'md', className: 'omen-stack' },
          h('div', { className: 'omen-card-head' },
            h('span', { className: 'omen-card-title' }, h(icons.shield, { size: 15 }), t.oghCenterTitle),
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              icon: h(icons.refreshCw, { size: 14 }),
              loading: pendingMethod === 'refresh-ogh',
              disabled: hasBusy,
              onClick: function () { void runMethod('refresh-ogh', {}, false); },
            }, t.rescanOgh)
          ),
          h('div', { className: 'omen-card-desc' }, t.oghCenterDesc),
          h('div', { className: 'omen-ogh-modes' },
            ['coexist', 'observe', 'takeover'].map(function (mKey) {
              var info = t.oghModeCards[mKey];
              return h('button', {
                key: mKey,
                type: 'button',
                className: 'omen-mode-btn',
                'data-active': ogh.mode === mKey ? 'true' : 'false',
                disabled: hasBusy,
                onClick: function () { void runMethod('set-ogh-mode', { mode: mKey }, true); },
              },
                h('div', { className: 'omen-mode-head' }, h('span', null, info.name)),
                h('div', { className: 'omen-mode-desc' }, info.desc)
              );
            })
          ),
          h('div', { className: 'omen-probe-grid' },
            h('div', { className: 'omen-probe-cell' },
              h('div', { className: 'omen-probe-label' }, t.oghServicesLabel),
              h('div', { className: 'omen-probe-val' },
                ogh.services && ogh.services.length > 0 ? ogh.services.join(', ') : t.oghNone)
            ),
            h('div', { className: 'omen-probe-cell' },
              h('div', { className: 'omen-probe-label' }, t.oghProcsLabel),
              h('div', { className: 'omen-probe-val' },
                ogh.processes && ogh.processes.length > 0 ? ogh.processes.join(', ') : t.oghNone)
            ),
            h('div', { className: 'omen-probe-cell' },
              h('div', { className: 'omen-probe-label' }, t.oghOverridesLabel),
              h('div', { className: 'omen-probe-val' }, String(ogh.overrideCount || 0))
            ),
            h('div', { className: 'omen-probe-cell' },
              h('div', { className: 'omen-probe-label' }, t.cpuPower.conflictWarn),
              h('div', { className: 'omen-probe-val' },
                ogh.externalTuningTools && ogh.externalTuningTools.length > 0 ? ogh.externalTuningTools.join(', ') : '-')
            )
          )
        ),

        h(ui.Card, { padding: 'md', className: 'omen-stack' },
          h('div', { className: 'omen-card-title' }, t.safetyTitle),
          [
            { key: 'restoreBiosOnExit', label: t.safetyLabels.restoreBiosOnExit },
            { key: 'dryRunWrites', label: t.safetyLabels.dryRunWrites },
            { key: 'simulationMode', label: t.safetyLabels.simulationMode },
          ].map(function (item) {
            return h('div', { key: item.key, className: 'omen-control-row' },
              h('span', { className: 'omen-row-title' }, item.label),
              h(ui.ToggleSwitch, {
                enabled: Boolean(safety[item.key]),
                size: 'sm', color: 'blue',
                onChange: function (val) {
                  var nextSafety = Object.assign({}, safety);
                  nextSafety[item.key] = val;
                  void runMethod('set-safety-options', nextSafety, false);
                },
              })
            );
          })
        ),

        h(ui.Card, { padding: 'md', className: 'omen-stack' },
          h('div', { className: 'omen-card-head' },
            h('span', { className: 'omen-card-title' }, t.probeTitle),
            h(ui.Button, {
              variant: 'outline', size: 'sm',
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
              { label: t.probe.thermalPolicy, val: status.wmiProbe && status.wmiProbe.thermalPolicyVersion !== undefined ? 'V' + status.wmiProbe.thermalPolicyVersion : '-' },
              { label: t.probe.extremeSupport, val: status.wmiProbe ? ((status.wmiProbe.extremeModeSupport ? t.yes : t.no) + ' / ' + (status.wmiProbe.extremeModeUnlock ? 'Unlock' : '-')) : '-' },
              { label: t.probe.adapterWatts, val: status.wmiProbe && status.wmiProbe.adapterWatts ? status.wmiProbe.adapterWatts + ' W' : '-' },
              { label: t.probe.fanCount, val: String((status.wmiProbe && status.wmiProbe.fanCount) || 2) },
              { label: t.probe.safeRange, val: minRpm + ' - ' + maxRpm + ' RPM' },
              { label: t.probe.irSensor, val: status.wmiProbe && status.wmiProbe.irSensorSupport ? t.yes : t.no },
            ].map(function (cell) {
              return h('div', { key: cell.label, className: 'omen-probe-cell' },
                h('div', { className: 'omen-probe-label' }, cell.label),
                h('div', { className: 'omen-probe-val' }, cell.val)
              );
            })
          ),
          status.wmiProbe && status.wmiProbe.reason && h('div', { className: 'omen-card-desc' }, status.wmiProbe.reason)
        ),

        h(ui.Card, { padding: 'md', className: 'omen-stack' },
          h('div', { className: 'omen-card-title' }, t.traceTitle),
          !status.commandLogs || status.commandLogs.length === 0
            ? h('div', { className: 'omen-card-desc' }, t.emptyLogs)
            : h('div', { className: 'omen-table-wrap' },
                h('table', { className: 'omen-table' },
                  h('thead', null,
                    h('tr', null,
                      h('th', null, t.traceCols.op),
                      h('th', null, t.traceCols.cmd),
                      h('th', null, t.traceCols.payload),
                      h('th', null, t.traceCols.status)
                    )
                  ),
                  h('tbody', null,
                    status.commandLogs.map(function (entry, idx) {
                      return h('tr', { key: idx },
                        h('td', null, entry.operation),
                        h('td', { className: 'omen-mono' }, entry.commandType),
                        h('td', { className: 'omen-mono' }, entry.payloadHex),
                        h('td', null, entry.dryRun ? 'dry-run' : entry.simulated ? 'preview' : entry.ok ? 'ok' : entry.message)
                      );
                    })
                  )
                )
              )
        ),

        h(ui.Card, { padding: 'md', className: 'omen-stack' },
          h('div', { className: 'omen-card-head' },
            h('span', { className: 'omen-card-title' }, t.sidecarLogs),
            h(ui.Button, {
              variant: 'ghost', size: 'sm',
              onClick: function () { void host.getLogs().then(setSidecarLogs).catch(function () {}); },
            }, t.refresh)
          ),
          h('pre', { className: 'omen-log-pre' }, sidecarLogs.length > 0 ? sidecarLogs.join('\n') : t.emptyLogs)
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
