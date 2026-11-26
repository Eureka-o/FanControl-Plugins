(function () {
  'use strict';

  var runtime = window.FanControlPluginHost;
  if (!runtime || runtime.version !== 1 || !runtime.React || !runtime.ui) {
    throw new Error('FanControlPluginHost v1 is required');
  }

  var React = runtime.React;
  var h = React.createElement;

  var SVG_W = 620;
  var SVG_H = 220;
  var PAD_L = 48;
  var PAD_R = 20;
  var PAD_T = 22;
  var PAD_B = 30;
  var TEMP_MIN = 35;
  var TEMP_MAX = 100;

  var COPY = {
    'zh-CN': {
      subtitle: '调节惠普暗影精灵风扇转速、性能档位与功耗释放',
      liveMode: '已连接主板控制',
      previewMode: '演示预览模式',
      dryRunTag: '安全空跑中',
      observeTag: '仅查看模式',
      restoreAuto: '恢复系统自动调速',
      refresh: '刷新硬件状态',
      maxFanQuick: '一键强冷',
      maxFanActive: '停止强冷',
      moreActions: '更多操作',
      loadingText: '正在读取暗影精灵硬件状态...',
      oghBadges: {
        notRunning: 'OMEN Hub 未运行',
        coexist: 'OMEN Hub 共存',
        observe: '已交给 OMEN Hub',
        takeover: '强制接管中',
        override: '检测到 OMEN Hub 改写',
      },
      banners: {
        overrideTitle: '检测到 OMEN Gaming Hub 修改了风扇转速。建议二选一：切为「仅查看」交给官方软件，或开启「强制接管」。',
        switchObserve: '切为仅查看',
        switchTakeover: '开启强制接管',
        observeInfo: '当前处于「仅查看模式」：所有风扇与功耗调节已交给 OMEN Gaming Hub，这里仅展示实时温度与转速。',
        backCoexist: '切回智能共存',
        dryRun: '安全空跑已开启：调整参数仅做演练记录，不会写入真实硬件。',
        preview: '当前设备未检测到暗影精灵风扇接口或开启了演示模式，所有开关与曲线均可交互体验。',
      },
      tabs: {
        overview: '日常调节',
        curves: '双风扇曲线',
        joint: '联合降噪',
        hardware: '功耗与硬件',
        diagnostics: '兼容与高级',
      },
      kpi: {
        cpuTemp: 'CPU 温度',
        gpuTemp: 'GPU 温度',
        cpuFan: 'CPU 风扇',
        gpuFan: 'GPU 风扇',
        idleGpu: '独显休眠待机',
        tachDirect: '实测转速',
        estimated: '档位估算',
        thermalLevels: { cool: '清凉', warm: '正常', hot: '偏高', critical: '过热' },
        controlLabelPrefix: '当前：',
      },
      modeTitle: '整机性能档位',
      modes: {
        quiet: { name: '安静', desc: '低风扇噪音，适合办公、浏览网页与夜间挂机' },
        balanced: { name: '均衡', desc: '日常综合档位，在温度控制与静音之间自动取舍' },
        performance: { name: '狂暴', desc: '解锁高功耗与更大风量，适合大型游戏与渲染' },
        master: { name: '自定义调速', desc: '启用下方「温控曲线」或「固定转速」时自动切入此档' },
      },
      quickTitle: '风扇调速方式与共存策略',
      strategyTitle: '风扇由谁控制',
      strategies: {
        'bios-auto': '系统自动',
        curve: '温控曲线',
        manual: '固定转速',
      },
      strategyHints: {
        'bios-auto': '由笔记本主板（BIOS）按出厂温度策略自动调节转速，最省心。',
        curve: '由下方的双风扇温度曲线控制，可分别设定 CPU 与 GPU 的温升转速。',
        manual: '锁定为你指定的固定转速；可在右侧面板随时微调或切换百分比。',
      },
      editCurvesLink: '去调整双风扇曲线 →',
      maxFanTitle: '一键强冷 (Max Fan)',
      maxFanDesc: '立刻将双风扇拉至最高转速全力散热，切换模式后自动解除',
      oghStrategyLabel: '与 OMEN Hub 协作方式',
      oghStrategyHint: '如果电脑装有官方 OMEN Gaming Hub，建议保持智能共存以免互相抢控制权',
      oghShort: {
        coexist: '智能共存（推荐）',
        observe: '仅查看（交给官方）',
        takeover: '强制接管',
      },
      manualTitle: '固定转速调节',
      linkFans: '双风扇同步',
      cpuFanLabel: 'CPU 目标转速',
      gpuFanLabel: 'GPU 目标转速',
      applyManual: '应用固定转速',
      applyManualAndSwitch: '应用并切换为固定转速',
      observeDisabledHint: '「仅查看模式」下已暂停写入风扇设置，如需调节请切回智能共存。',
      curveGuide: {
        activeStatus: '双风扇温控曲线正在生效',
        standbyStatus: '曲线尚未激活（当前方式：{{mode}}）',
        activateNow: '立即启用曲线控温',
        saveAll: '保存全部更改',
        revertAll: '撤销未保存更改',
        dirtySavedToast: '双风扇曲线已保存',
        copiedToast: '已将曲线节点与配置同步到 {{target}}',
        hint: '拖动圆点改温度和转速 · 点选下方节点精确输入 · 双击画布空白处加点',
        legendTarget: '目标转速曲线',
        legendLive: '当前实时温度',
        legendFlat: '首尾温度外自动保持',
      },
      curveCpu: 'CPU 风扇曲线',
      curveGpu: 'GPU 风扇曲线',
      unsavedTag: '未保存',
      liveTargetBadge: '当前 {{temp}}°C → 目标 {{rpm}} RPM',
      syncToOther: { cpu: '复制到 GPU', gpu: '复制到 CPU' },
      nodeLabel: '节点 #{{index}}',
      nodeTempLabel: '触发温度 (°C)',
      nodeRpmLabel: '目标转速 (RPM)',
      addPoint: '加点',
      removePoint: '删除',
      advancedCurveTitle: '平滑响应与过温保护',
      advancedCurveSummary: '升温 {{up}} 秒 · 降温 {{down}} 秒 · {{protect}}',
      protectOnShort: '92°C 过温保护已开',
      protectOffShort: '92°C 保护未开',
      responseTime: '升温跟手时间',
      responseTimeDesc: '温度骤升时提前缓冲，避免瞬时噪声',
      loweringDelay: '降温维持时间',
      loweringDelayDesc: '温度降下来后延迟几秒再降速，防止频繁起落',
      highTempProtect: '92°C 过温满速保护',
      highTempDesc: '当 CPU 或 GPU 温度达到 92°C 时强制全速散热以确保安全',
      revertBtn: '撤销',
      applyAndActivateCurve: '保存并启用曲线',
      applyCurve: '保存曲线',
      presets: { quiet: '静音', balanced: '均衡', aggressive: '激进' },
      seconds: '秒',
      gpuPower: {
        title: '显卡功耗释放 (TGP)',
        desc: '控制独立显卡的最高供电上限，影响游戏帧率与发热',
        minimum: '省电基础档',
        medium: '标准自定义',
        maximum: '满血 + 动态加速',
        boostOn: '动态加速：已启用',
        boostOff: '动态加速：未启用',
        verified: '硬件校验通过',
      },
      cpuPower: {
        title: '处理器功耗墙 (PL1 / PL2)',
        desc: '调节 CPU 长期持续功率（PL1）与短时峰值加速功率（PL2）',
        pl1: '持续功耗上限 (PL1)',
        pl2: '短时加速上限 (PL2)',
        apply: '应用功耗墙',
        reset: '恢复出厂默认',
        conflictWarn: '检测到其他调压或功耗软件正在运行：',
      },
      batteryCare: {
        title: '电池养护（约 80% 充电上限）',
        desc: '长期插电使用时限制充电上限，减缓电池鼓包与老化',
      },
      overdrive: {
        title: '屏幕极速响应 (Overdrive)',
        desc: '缩短高刷新率屏幕像素切换时间，减少高速画面拖影',
      },
      hwInfoTitle: '本机硬件与电源概览（只读）',
      muxLabel: '显卡输出模式',
      muxMap: { hybrid: '混合输出', discrete: '独显直连', optimus: '智能切换', unknown: '暂不支持读取' },
      adapterLabel: '当前接入电源 / 出厂标配',
      ocpOtpLabel: '温度 / 电流保护',
      ocpOtpOk: '正常',
      chassisTempLabel: '机身温感探头',
      sensorUnavailable: '当前机型无此传感器',
      supportBadge: { supported: '本机支持', unsupported: '当前机型不支持', preview: '演示模式' },
      oghCenterTitle: 'OMEN Gaming Hub 协作设置',
      oghCenterDesc: '自动检测惠普官方软件服务。若出现转速被抢回，可在此调整控制优先级。',
      rescanOgh: '重新检测',
      oghServicesLabel: '官方后台服务',
      oghProcsLabel: '官方运行进程',
      oghNone: '未检测到官方软件运行',
      oghOverridesLabel: '检测到冲突次数',
      oghModeCards: {
        coexist: { name: '智能共存（推荐）', desc: '启动时不强抢控制权，温和轮询并自动留意官方软件改动' },
        observe: { name: '仅查看（交给官方软件）', desc: '完全交由 OMEN Gaming Hub 控制，FanControl 只负责查看状态' },
        takeover: { name: '强制接管（定时维持）', desc: '每 15 秒刷新一次转速锁；使用前建议先关闭官方温控功能' },
      },
      safetyTitle: '安全保护开关',
      safetyLabels: {
        restoreBiosOnExit: '关闭软件或休眠时自动交还系统调速',
        dryRunWrites: '空跑演练模式（仅记录不写硬件）',
        simulationMode: '演示预览模式（未接实机时测试界面）',
      },
      diagToggleTitle: '高级硬件诊断与底层日志',
      diagToggleDesc: '用于排查机型兼容问题或反馈给开发者，日常使用无需关注',
      diagShow: '展开诊断面板',
      diagHide: '收起诊断面板',
      probeTitle: '底层硬件接口支持情况',
      copyDiag: '复制诊断 JSON',
      copiedDiag: '已复制诊断信息',
      traceTitle: '最近硬件指令记录',
      sidecarLogs: '后台进程运行日志',
      emptyLogs: '暂无记录',
      probe: {
        category: '接口类型',
        swFanControl: '软件直控风扇',
        thermalPolicy: '热策略代次',
        extremeSupport: '狂暴解锁支持',
        adapterWatts: '标配电源',
        fanCount: '风扇数量',
        safeRange: '安全转速范围',
        irSensor: '机身红外温感',
      },
      traceCols: { op: '操作', cmd: '指令码', payload: '数据帧', status: '结果' },
      yes: '支持',
      no: '不支持',
      curveUnitAxisRpm: 'RPM',
      curveUnitAxisTemp: '°C',
      curveView: { both: '同时显示', cpu: '仅看 CPU', gpu: '仅看 GPU' },
      joint: {
        overviewTitle: '本机与外置散热器声学平衡',
        laptopSide: 'HP OMEN 电脑双风扇',
        coolerSide: '外置磁吸散热器',
        coolerConnected: '已连接实时协同',
        coolerStandby: '未连接（演示参考）',
        coolerOffline: '未连接外置散热器',
        matchedHint: '等噪目标转速 {{rpm}} RPM · 已微调 {{delta}}',
        diffMatched: '两边噪音基本接近',
        diffLaptopLouder: '电脑略响 +{{db}} dB',
        diffCoolerLouder: '散热器略响 +{{db}} dB',
        controlTitle: '联合学习控制与权重调节',
        controlDesc: '开启「温控曲线」后，自动对比散热器当前噪声并调节本机转速，使两侧听感接近。78°C 以上会逐步锁定保护不降速。',
        enableLabel: '启用联合等噪联动',
        followLabel: '随散热器转速自动跟随',
        weightLabel: '两边噪音权重分配（本机占比 {{w}}%）',
        weightHint: '50% = 两边响度接近；调低让电脑更安静（散热器承担更多），调高让电脑承担更多风量。',
        presets: {
          quietLaptop: '电脑偏静音 (25%)',
          balanced: '等噪平衡 (50%)',
          perfLaptop: '电脑偏性能 (75%)',
        },
        maxDeltaLabel: '单次最大调整幅度 (±RPM)',
        noiseOffsetLabel: '人工听感偏置 (dB)',
        protocolHint: '已预留联合学习外部微调接口（协议 v{{ver}}，当前偏置 {{bias}} RPM）',
        lutTitle: '智能声学扫描与内置噪音表',
        lutDesc: '内置默认声学表开箱即用；连接麦克风后可点击自动扫描，通过逐档调速并比较声音建立实机对照表。',
        sourceDefault: '内置默认表',
        sourceScanned: '麦克风实测校准',
        sourceCalibrated: '已校准扩展',
        scanStart: '开始智能扫描（电脑风扇）',
        scanStop: '停止并恢复原模式',
        scanCooler: '采集当前散热器噪声点',
        resetLut: '恢复默认内置表',
        colLaptop: '电脑风扇转速表',
        colCooler: '散热器转速表',
        rpmCol: '转速 (RPM)',
        dbCol: '相对噪声 (dB)',
        scanAmbient: '正在采样环境底噪...',
        scanStep: '扫描第 {{cur}}/{{total}} 档：{{rpm}} RPM...',
        scanDone: '已完成 {{count}} 档声学扫描并保存到内置表',
        scanCoolerDone: '已记录散热器 {{rpm}} RPM ≈ {{db}} dB',
        micError: '无法读取麦克风（演示模式下已跳过实测采样）',
        needCoolerForPoint: '请先连接外置散热器后再采集散热器噪声点',
      },
    },
    'en-US': {
      subtitle: 'Control HP OMEN fan speeds, performance modes, and power limits cleanly',
      liveMode: 'Hardware Connected',
      previewMode: 'Interactive Preview',
      dryRunTag: 'Dry-Run Safe',
      observeTag: 'Read-Only',
      restoreAuto: 'Restore System Auto',
      refresh: 'Refresh Hardware',
      maxFanQuick: 'Max Fan',
      maxFanActive: 'Stop Max Fan',
      moreActions: 'More actions',
      loadingText: 'Reading HP OMEN hardware status...',
      oghBadges: {
        notRunning: 'OMEN Hub Idle',
        coexist: 'OMEN Hub Coexist',
        observe: 'Deferred to OMEN Hub',
        takeover: 'Active Takeover',
        override: 'OMEN Hub Override',
      },
      banners: {
        overrideTitle: 'OMEN Gaming Hub updated fan levels externally. Switch to Read-Only or enable Active Takeover.',
        switchObserve: 'Switch to Read-Only',
        switchTakeover: 'Enable Takeover',
        observeInfo: 'Read-Only mode active: FanControl monitors sensors while OMEN Gaming Hub manages hardware.',
        backCoexist: 'Back to Coexist',
        dryRun: 'Dry-run enabled: hardware writes are simulated in logs only.',
        preview: 'No OMEN fan interface detected or simulation is enabled: all controls remain interactive.',
      },
      tabs: {
        overview: 'Fan & Modes',
        curves: 'Fan Curves',
        joint: 'Joint Acoustic',
        hardware: 'Power & Hardware',
        diagnostics: 'Compatibility',
      },
      kpi: {
        cpuTemp: 'CPU Temp',
        gpuTemp: 'GPU Temp',
        cpuFan: 'CPU Fan',
        gpuFan: 'GPU Fan',
        idleGpu: 'Discrete GPU asleep',
        tachDirect: 'Live RPM',
        estimated: 'Level estimate',
        thermalLevels: { cool: 'Cool', warm: 'Normal', hot: 'Warm', critical: 'Hot' },
        controlLabelPrefix: 'Mode: ',
      },
      modeTitle: 'System Performance Mode',
      modes: {
        quiet: { name: 'Quiet', desc: 'Lower fan noise for desk work, reading, and light tasks' },
        balanced: { name: 'Balanced', desc: 'Automatic everyday balance between cooling and acoustics' },
        performance: { name: 'Performance', desc: 'Higher power limits and airflow for gaming or heavy loads' },
        master: { name: 'Custom Control', desc: 'Activated automatically when using custom curves or fixed RPM' },
      },
      quickTitle: 'Fan Control & OMEN Hub',
      strategyTitle: 'Control Source',
      strategies: { 'bios-auto': 'System Auto', curve: 'Fan Curves', manual: 'Fixed RPM' },
      strategyHints: {
        'bios-auto': 'Laptop firmware manages fan speed automatically based on load.',
        curve: 'Follows the custom CPU & GPU temperature curves configured in the Fan Curves tab.',
        manual: 'Locks fans to the fixed RPM chosen in the Manual Speed panel on the right.',
      },
      editCurvesLink: 'Edit Fan Curves →',
      maxFanTitle: 'Max Fan Boost',
      maxFanDesc: 'Spin both fans at maximum speed immediately (released when switching modes)',
      oghStrategyLabel: 'OMEN Hub Collaboration',
      oghStrategyHint: 'Smart Coexist avoids fighting OMEN Gaming Hub over fan control',
      oghShort: { coexist: 'Coexist (Rec.)', observe: 'Read-Only', takeover: 'Takeover' },
      manualTitle: 'Fixed Fan Speed',
      linkFans: 'Sync Fans',
      cpuFanLabel: 'CPU Target RPM',
      gpuFanLabel: 'GPU Target RPM',
      applyManual: 'Apply Fixed Speed',
      applyManualAndSwitch: 'Apply & Switch to Fixed Speed',
      observeDisabledHint: 'Writes are paused in Read-Only mode. Switch back to Coexist to adjust.',
      curveGuide: {
        activeStatus: 'Dual fan curves are active',
        standbyStatus: 'Curves saved on standby (current mode: {{mode}})',
        activateNow: 'Enable Curve Control',
        saveAll: 'Save All Changes',
        revertAll: 'Discard Changes',
        dirtySavedToast: 'Fan curves saved',
        copiedToast: 'Copied curve points and timing to {{target}}',
        hint: 'Drag dots to adjust temp & RPM · Click a node below for exact values · Double-click blank area to add',
        legendTarget: 'Target Curve',
        legendLive: 'Current Temp',
        legendFlat: 'Clamped outside range',
      },
      curveCpu: 'CPU Fan Curve',
      curveGpu: 'GPU Fan Curve',
      unsavedTag: 'Unsaved',
      liveTargetBadge: 'Now {{temp}}°C → {{rpm}} RPM',
      syncToOther: { cpu: 'Copy to GPU', gpu: 'Copy to CPU' },
      nodeLabel: 'Point #{{index}}',
      nodeTempLabel: 'Temp (°C)',
      nodeRpmLabel: 'Speed (RPM)',
      addPoint: 'Add',
      removePoint: 'Remove',
      advancedCurveTitle: 'Ramp Timing & Overheat Guard',
      advancedCurveSummary: 'Up {{up}}s · Down {{down}}s · {{protect}}',
      protectOnShort: '92°C guard on',
      protectOffShort: '92°C guard off',
      responseTime: 'Ramp-up delay',
      responseTimeDesc: 'Smooths sudden temperature spikes before speeding up',
      loweringDelay: 'Cooldown hold',
      loweringDelayDesc: 'Waits before slowing down after load drops',
      highTempProtect: '92°C Overheat Full Speed',
      highTempDesc: 'Forces full fan speed whenever CPU or GPU hits 92°C',
      revertBtn: 'Revert',
      applyAndActivateCurve: 'Save & Enable Curve',
      applyCurve: 'Save Curve',
      presets: { quiet: 'Quiet', balanced: 'Balanced', aggressive: 'Turbo' },
      seconds: 's',
      gpuPower: {
        title: 'GPU Power Limit (TGP)',
        desc: 'Sets discrete graphics power ceiling affecting gaming FPS and heat',
        minimum: 'Base TGP',
        medium: 'Standard',
        maximum: 'Max + Dynamic Boost',
        boostOn: 'Dynamic Boost: On',
        boostOff: 'Dynamic Boost: Off',
        verified: 'Hardware Verified',
      },
      cpuPower: {
        title: 'CPU Power Limits (PL1 / PL2)',
        desc: 'Sets sustained (PL1) and short boost (PL2) processor wattage limits',
        pl1: 'Sustained Limit (PL1)',
        pl2: 'Short Boost Limit (PL2)',
        apply: 'Apply Limits',
        reset: 'Restore BIOS Default',
        conflictWarn: 'Other power tools running:',
      },
      batteryCare: {
        title: 'Battery Care (~80% Cap)',
        desc: 'Stops charging around 80% to preserve battery health when plugged in',
      },
      overdrive: {
        title: 'Display Overdrive',
        desc: 'Speeds up pixel transitions on high-refresh panels to reduce ghosting',
      },
      hwInfoTitle: 'Hardware & Power Overview (Read-Only)',
      muxLabel: 'GPU Output Mode',
      muxMap: { hybrid: 'Hybrid Graphics', discrete: 'Discrete Only', optimus: 'Optimus', unknown: 'Unavailable' },
      adapterLabel: 'Connected / Rated Charger',
      ocpOtpLabel: 'Thermal / Current Flags',
      ocpOtpOk: 'Normal',
      chassisTempLabel: 'Chassis Sensor',
      sensorUnavailable: 'Not present on this model',
      supportBadge: { supported: 'Supported', unsupported: 'Not Supported', preview: 'Preview' },
      oghCenterTitle: 'OMEN Gaming Hub Compatibility',
      oghCenterDesc: 'Monitors official HP OMEN services and adjusts priority if external overrides occur.',
      rescanOgh: 'Rescan',
      oghServicesLabel: 'Detected Services',
      oghProcsLabel: 'Running Processes',
      oghNone: 'No OMEN Hub services detected',
      oghOverridesLabel: 'External Overrides',
      oghModeCards: {
        coexist: { name: 'Smart Coexist (Rec.)', desc: 'Avoids startup conflicts, polls gently, and watches for OGH changes' },
        observe: { name: 'Read-Only (OGH Priority)', desc: 'Lets OMEN Gaming Hub handle all hardware control' },
        takeover: { name: 'Active Takeover', desc: 'Refreshes fan locks every 15s; disable OGH fan control if enabled' },
      },
      safetyTitle: 'Safety Protections',
      safetyLabels: {
        restoreBiosOnExit: 'Restore System Auto on exit or sleep',
        dryRunWrites: 'Dry-run mode (log without writing hardware)',
        simulationMode: 'Preview simulation mode',
      },
      diagToggleTitle: 'Advanced Diagnostics & Logs',
      diagToggleDesc: 'Useful for troubleshooting device support; hidden by default',
      diagShow: 'Show Diagnostics',
      diagHide: 'Hide Diagnostics',
      probeTitle: 'Hardware Interface Capabilities',
      copyDiag: 'Copy Diagnostics JSON',
      copiedDiag: 'Diagnostics JSON copied',
      traceTitle: 'Recent Hardware Commands',
      sidecarLogs: 'Background Process Logs',
      emptyLogs: 'No records yet',
      probe: {
        category: 'Interface',
        swFanControl: 'SwFanControl',
        thermalPolicy: 'Thermal Policy',
        extremeSupport: 'Extreme Unlock',
        adapterWatts: 'Rated Charger',
        fanCount: 'Fans',
        safeRange: 'Safe RPM Range',
        irSensor: 'IR Sensor',
      },
      traceCols: { op: 'Action', cmd: 'Cmd', payload: 'Frame', status: 'Result' },
      yes: 'Yes',
      no: 'No',
      curveUnitAxisRpm: 'RPM',
      curveUnitAxisTemp: '°C',
      curveView: { both: 'Show Both', cpu: 'CPU Only', gpu: 'GPU Only' },
      joint: {
        overviewTitle: 'Laptop + External Cooler Acoustic Balance',
        laptopSide: 'HP OMEN Internal Fans',
        coolerSide: 'External Cooler Fan',
        coolerConnected: 'Connected & Syncing',
        coolerStandby: 'Simulated Preview',
        coolerOffline: 'Cooler Disconnected',
        matchedHint: 'Matched target {{rpm}} RPM · Offset {{delta}}',
        diffMatched: 'Acoustic levels balanced',
        diffLaptopLouder: 'Laptop louder +{{db}} dB',
        diffCoolerLouder: 'Cooler louder +{{db}} dB',
        controlTitle: 'Joint Learning Controls & Weight',
        controlDesc: 'In Fan Curves mode, dynamically trims laptop fan RPM to match cooler noise. Safely fades out reductions above 78°C.',
        enableLabel: 'Enable Joint Acoustic Matching',
        followLabel: 'Follow Cooler Speed Automatically',
        weightLabel: 'Acoustic Weight Split (Laptop {{w}}%)',
        weightHint: '50% targets equal noise; lower favors a quieter laptop while higher lets OMEN fans carry more airflow.',
        presets: {
          quietLaptop: 'Quiet Laptop (25%)',
          balanced: 'Balanced (50%)',
          perfLaptop: 'Perf Laptop (75%)',
        },
        maxDeltaLabel: 'Max RPM Adjustment (±)',
        noiseOffsetLabel: 'Perceived Trim (dB)',
        protocolHint: 'Reserved joint-learning hook ready (Protocol v{{ver}}, external bias {{bias}} RPM)',
        lutTitle: 'Smart Acoustic Scan & Built-in LUT',
        lutDesc: 'Uses the built-in acoustic curve out of the box or steps fans automatically using your microphone to build a custom LUT.',
        sourceDefault: 'Built-in Default LUT',
        sourceScanned: 'Mic Scanned LUT',
        sourceCalibrated: 'Calibrated LUT',
        scanStart: 'Start Smart Scan (Laptop)',
        scanStop: 'Stop & Restore Mode',
        scanCooler: 'Sample Current Cooler Point',
        resetLut: 'Reset Built-in LUT',
        colLaptop: 'Laptop Noise Table',
        colCooler: 'Cooler Noise Table',
        rpmCol: 'Speed (RPM)',
        dbCol: 'Rel. Noise (dB)',
        scanAmbient: 'Sampling ambient noise floor...',
        scanStep: 'Scanning step {{cur}}/{{total}}: {{rpm}} RPM...',
        scanDone: 'Saved {{count}}-point acoustic lookup table',
        scanCoolerDone: 'Recorded cooler {{rpm}} RPM ≈ {{db}} dB',
        micError: 'Microphone unavailable or permission denied',
        needCoolerForPoint: 'Connect the external cooler first to sample its noise point',
      },
    },
    'ja-JP': {
      subtitle: 'HP OMEN のファン速度・性能モード・電力設定をわかりやすく調整',
      liveMode: 'ハードウェア接続中',
      previewMode: 'プレビュー模擬',
      dryRunTag: 'ドライラン保護',
      observeTag: '監視のみ',
      restoreAuto: '自動制御に戻す',
      refresh: '状態を更新',
      maxFanQuick: '最大冷却',
      maxFanActive: '最大冷却を停止',
      moreActions: 'その他の操作',
      loadingText: 'HP OMEN ハードウェア状態を読み込み中...',
      oghBadges: {
        notRunning: 'OGH 未稼働',
        coexist: 'OGH 共存',
        observe: 'OGH 優先中',
        takeover: '積極制御中',
        override: 'OGH 上書き検出',
      },
      banners: {
        overrideTitle: 'OMEN Gaming Hub がファン設定を変更しました。「監視のみ」または「積極制御」を選択できます。',
        switchObserve: '監視のみへ',
        switchTakeover: '積極制御を有効化',
        observeInfo: '監視のみモード中：すべての制御を OMEN Gaming Hub に任せ、ここでは状態表示のみ行います。',
        backCoexist: '共存に戻す',
        dryRun: 'ドライラン保護中：設定は記録のみで実機へは書き込まれません。',
        preview: 'OMEN 制御インターフェース未検出またはプレビュー中です：全機能を試用できます。',
      },
      tabs: {
        overview: '日常調整',
        curves: 'ファン曲線',
        joint: '連動静音',
        hardware: '電力と本体機能',
        diagnostics: '互換性と詳細',
      },
      kpi: {
        cpuTemp: 'CPU 温度',
        gpuTemp: 'GPU 温度',
        cpuFan: 'CPU ファン',
        gpuFan: 'GPU ファン',
        idleGpu: 'dGPU 待機中',
        tachDirect: '実測回転数',
        estimated: '推定回転数',
        thermalLevels: { cool: '快適', warm: '標準', hot: '高め', critical: '高温' },
        controlLabelPrefix: '現在：',
      },
      modeTitle: 'パフォーマンスモード',
      modes: {
        quiet: { name: '静音', desc: '作業や夜間利用向けの静かな設定' },
        balanced: { name: 'バランス', desc: '日常向けの温度・騒音バランス制御' },
        performance: { name: 'パフォーマンス', desc: 'ゲームや高負荷向けのフル冷却・高出力' },
        master: { name: 'カスタム', desc: 'ファン曲線または固定 RPM 使用時に自動適用' },
      },
      quickTitle: 'ファン制御方式と共存設定',
      strategyTitle: 'ファンの制御方式',
      strategies: { 'bios-auto': 'システム自動', curve: '温度曲線', manual: '固定 RPM' },
      strategyHints: {
        'bios-auto': 'PC 本体の標準制御で負荷に応じて自動調整します。',
        curve: '「ファン曲線」タブで設定した CPU / GPU 温度カーブに従って動作します。',
        manual: '右側のパネルで指定した固定回転数にロックします。',
      },
      editCurvesLink: 'ファン曲線を編集 →',
      maxFanTitle: '最大冷却 (Max Fan)',
      maxFanDesc: '即座に最大回転数で排熱します（モード切替時に自動解除）',
      oghStrategyLabel: 'OMEN Hub 共存方式',
      oghStrategyHint: '公式ソフトと競合しないよう通常はスマート共存を推奨します',
      oghShort: { coexist: 'スマート共存（推奨）', observe: '監視のみ', takeover: '積極制御' },
      manualTitle: '固定回転数の設定',
      linkFans: 'CPU / GPU 連動',
      cpuFanLabel: 'CPU 目標回転数',
      gpuFanLabel: 'GPU 目標回転数',
      applyManual: '固定速度を適用',
      applyManualAndSwitch: '適用して固定速度へ切替',
      observeDisabledHint: '監視のみモードでは書き込みを行いません。調整するには共存へ戻してください。',
      curveGuide: {
        activeStatus: 'デュアルファン曲線が有効です',
        standbyStatus: '曲線は待機中です（現在：{{mode}}）',
        activateNow: '曲線制御を有効化',
        saveAll: 'すべての変更を保存',
        revertAll: '変更を取り消す',
        dirtySavedToast: 'ファン曲線を保存しました',
        copiedToast: '{{target}} に曲線をコピーしました',
        hint: '点をドラッグで移動 · 下のチップ選択で数値微調整・削除 · 空白をダブルクリックで点追加',
        legendTarget: '目標カーブ',
        legendLive: '現在温度',
        legendFlat: '端より外側は一定維持',
      },
      curveCpu: 'CPU ファン曲線',
      curveGpu: 'GPU ファン曲線',
      unsavedTag: '未保存',
      liveTargetBadge: '現在 {{temp}}°C → {{rpm}} RPM',
      syncToOther: { cpu: 'GPU にコピー', gpu: 'CPU にコピー' },
      nodeLabel: '点 #{{index}}',
      nodeTempLabel: '温度 (°C)',
      nodeRpmLabel: '回転数 (RPM)',
      addPoint: '点追加',
      removePoint: '削除',
      advancedCurveTitle: '応答速度と過熱保護',
      advancedCurveSummary: '昇速 {{up}}秒 · 減速 {{down}}秒 · {{protect}}',
      protectOnShort: '92°C 保護あり',
      protectOffShort: '92°C 保護なし',
      responseTime: '昇速応答時間',
      responseTimeDesc: '急な温度変化によるファン急変を和らげます',
      loweringDelay: '減速ディレイ',
      loweringDelayDesc: '温度低下後に一定時間待ってから回転数を下げます',
      highTempProtect: '92°C 過熱フル回転保護',
      highTempDesc: 'CPU または GPU が 92°C に達すると安全のため全速運転します',
      revertBtn: '元に戻す',
      applyAndActivateCurve: '保存して曲線適用',
      applyCurve: '曲線を保存',
      presets: { quiet: '静音', balanced: 'バランス', aggressive: '積極' },
      seconds: '秒',
      gpuPower: {
        title: 'GPU 電力上限 (TGP)',
        desc: '外部 GPU の消費電力枠を調整します',
        minimum: '省電力',
        medium: '標準',
        maximum: '最大 + Dynamic Boost',
        boostOn: 'Dynamic Boost：有効',
        boostOff: 'Dynamic Boost：無効',
        verified: 'ハードウェア検証済み',
      },
      cpuPower: {
        title: 'CPU 電力制限 (PL1 / PL2)',
        desc: '持続電力 (PL1) と短時間ブースト電力 (PL2) を調整します',
        pl1: '持続電力 (PL1)',
        pl2: 'ブースト電力 (PL2)',
        apply: '制限を適用',
        reset: '既定に戻す',
        conflictWarn: '競合する電力ツールを検出：',
      },
      batteryCare: {
        title: 'バッテリー保護（約 80% 上限）',
        desc: '充電上限を約 80% に抑えてバッテリー劣化を防ぎます',
      },
      overdrive: {
        title: 'Display Overdrive',
        desc: '高リフレッシュパネルの応答速度を高めて残像を抑えます',
      },
      hwInfoTitle: 'ハードウェア・電源情報（読み取り専用）',
      muxLabel: 'GPU 出力モード',
      muxMap: { hybrid: 'ハイブリッド', discrete: 'dGPU 直結', optimus: 'Optimus', unknown: '取得不可' },
      adapterLabel: '接続中 / 定格 AC',
      ocpOtpLabel: '温度 / 電流保護',
      ocpOtpOk: '正常',
      chassisTempLabel: '筐体温度センサー',
      sensorUnavailable: '非搭載',
      supportBadge: { supported: '対応', unsupported: '非対応', preview: 'プレビュー' },
      oghCenterTitle: 'OMEN Gaming Hub 連携設定',
      oghCenterDesc: '公式ソフトのサービス稼働を監視し、優先制御を調整します。',
      rescanOgh: '再スキャン',
      oghServicesLabel: '公式サービス',
      oghProcsLabel: '稼働プロセス',
      oghNone: '稼働中の公式ソフトは見つかりません',
      oghOverridesLabel: '上書き検出回数',
      oghModeCards: {
        coexist: { name: 'スマート共存（推奨）', desc: '起動競合を避け、外部変更を見守ります' },
        observe: { name: '監視のみ（公式優先）', desc: '制御を OMEN Gaming Hub に一任します' },
        takeover: { name: '積極制御（定期維持）', desc: '15秒ごとに制御を維持します' },
      },
      safetyTitle: '安全保護設定',
      safetyLabels: {
        restoreBiosOnExit: '終了・スリープ時に自動制御へ復元',
        dryRunWrites: 'ドライラン（書き込みなし）',
        simulationMode: 'プレビュー模擬モード',
      },
      diagToggleTitle: '詳細ハードウェア診断・ログ',
      diagToggleDesc: '通常利用では閉じることを推奨します',
      diagShow: '診断を開く',
      diagHide: '診断を閉じる',
      probeTitle: 'WMI インターフェース対応状況',
      copyDiag: '診断 JSON をコピー',
      copiedDiag: 'コピーしました',
      traceTitle: 'コマンド送信履歴',
      sidecarLogs: 'バックグラウンドログ',
      emptyLogs: '記録はまだありません',
      probe: {
        category: '状態',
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
      curveUnitAxisRpm: 'RPM',
      curveUnitAxisTemp: '°C',
      curveView: { both: '両方表示', cpu: 'CPU のみ', gpu: 'GPU のみ' },
      joint: {
        overviewTitle: 'PC本体と外付けクーラーの騒音バランス',
        laptopSide: 'HP OMEN 本体ファン',
        coolerSide: '外付けクーラー',
        coolerConnected: '接続中・連動待機',
        coolerStandby: 'プレビュー参照',
        coolerOffline: 'クーラー未接続',
        matchedHint: '等音目標 {{rpm}} RPM · 補正 {{delta}}',
        diffMatched: '双方の騒音が近い状態',
        diffLaptopLouder: 'PC側が +{{db}} dB 大きめ',
        diffCoolerLouder: 'クーラー側が +{{db}} dB 大きめ',
        controlTitle: '協調学習スイッチと重み付け',
        controlDesc: 'ファン曲線動作時にクーラー騒音へ近づくよう本体回転数を微調整します（78°C以上は冷却優先）。',
        enableLabel: '協調等音コントロールを有効化',
        followLabel: 'クーラー速度に自動追従',
        weightLabel: '騒音配分の重み（PC本体 {{w}}%）',
        weightHint: '50% で双方の騒音が均一。下げるとPC側がより静かになります。',
        presets: {
          quietLaptop: 'PC静音寄り (25%)',
          balanced: '等音バランス (50%)',
          perfLaptop: 'PC冷却寄り (75%)',
        },
        maxDeltaLabel: '最大調整幅 (±RPM)',
        noiseOffsetLabel: '微調整オフセット (dB)',
        protocolHint: '協調学習フック予約済み（Protocol v{{ver}} / 外部バイアス {{bias}} RPM）',
        lutTitle: 'スマート音響スキャンと内蔵LUT',
        lutDesc: '内蔵テーブルですぐ使え、マイクを使って回転数を切り替えながら実測テーブルを作成できます。',
        sourceDefault: '内蔵デフォルト表',
        sourceScanned: 'マイク実測表',
        sourceCalibrated: '調整済みテーブル',
        scanStart: 'スマートスキャン開始（PCファン）',
        scanStop: '中止して元に戻す',
        scanCooler: '現在のクーラー騒音を記録',
        resetLut: '内蔵表を初期化',
        colLaptop: 'PC本体テーブル',
        colCooler: 'クーラーテーブル',
        rpmCol: '回転数 (RPM)',
        dbCol: '相対騒音 (dB)',
        scanAmbient: '環境音を測定中...',
        scanStep: 'ステップ {{cur}}/{{total}} 測定中: {{rpm}} RPM...',
        scanDone: '{{count}} 点の音響テーブルを保存しました',
        scanCoolerDone: 'クーラー {{rpm}} RPM ≈ {{db}} dB を記録しました',
        micError: 'マイクを使用できません',
        needCoolerForPoint: '外付けクーラー接続後に測定してください',
      },
    },
  };

  function pickCopy(locale) {
    var low = String(locale || '').toLowerCase();
    if (low.indexOf('zh') === 0) return COPY['zh-CN'];
    if (low.indexOf('ja') === 0) return COPY['ja-JP'];
    return COPY['en-US'];
  }

  function delayMs(ms, abortCtrl) {
    return new Promise(function (resolve, reject) {
      if (abortCtrl && abortCtrl.aborted) {
        reject(new Error('aborted'));
        return;
      }
      var tid = window.setTimeout(resolve, ms);
      if (abortCtrl) {
        abortCtrl.onAbort = function () {
          window.clearTimeout(tid);
          reject(new Error('aborted'));
        };
      }
    });
  }

  function sampleMicDbfs(durationMs, abortCtrl) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return Promise.reject(new Error('mic_unavailable'));
    }
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return Promise.reject(new Error('audiocontext_unavailable'));
    }
    return navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    }).then(function (stream) {
      var ctx = new AudioCtx();
      var src = ctx.createMediaStreamSource(stream);
      var analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);
      var buf = new Float32Array(analyser.fftSize);
      var samples = [];
      return new Promise(function (resolve, reject) {
        var stopped = false;
        function cleanup() {
          if (stopped) return;
          stopped = true;
          try { src.disconnect(); } catch (e) {}
          stream.getTracks().forEach(function (tr) { tr.stop(); });
          try { void ctx.close(); } catch (e) {}
        }
        var iv = window.setInterval(function () {
          if (abortCtrl && abortCtrl.aborted) {
            window.clearInterval(iv);
            window.clearTimeout(doneTimer);
            cleanup();
            reject(new Error('aborted'));
            return;
          }
          analyser.getFloatTimeDomainData(buf);
          var sum = 0;
          for (var i = 0; i < buf.length; i++) {
            sum += buf[i] * buf[i];
          }
          var rms = Math.sqrt(sum / buf.length);
          var db = 20 * Math.log10(Math.max(rms, 1e-6));
          samples.push(db);
        }, 120);
        var doneTimer = window.setTimeout(function () {
          window.clearInterval(iv);
          cleanup();
          if (samples.length === 0) {
            resolve(-60);
            return;
          }
          var total = samples.reduce(function (a, b) { return a + b; }, 0);
          resolve(total / samples.length);
        }, durationMs);
      });
    });
  }

  function clamp(v, minV, maxV) {
    return Math.max(minV, Math.min(maxV, v));
  }

  function cloneCurve(curve) {
    if (!curve) {
      return {
        points: [],
        responseTime: 2,
        loweringDelay: 5,
        highTemperatureProtection: true,
      };
    }
    return {
      points: (curve.points || []).map(function (pt) {
        return { temperature: Math.round(pt.temperature), rpm: Math.round(pt.rpm) };
      }).sort(function (a, b) { return a.temperature - b.temperature; }),
      responseTime: curve.responseTime !== undefined ? curve.responseTime : 2,
      loweringDelay: curve.loweringDelay !== undefined ? curve.loweringDelay : 5,
      highTemperatureProtection: curve.highTemperatureProtection !== false,
    };
  }

  function curvesEqual(a, b) {
    if (!a || !b) return false;
    var pa = (a.points || []).slice().sort(function (x, y) { return x.temperature - y.temperature; });
    var pb = (b.points || []).slice().sort(function (x, y) { return x.temperature - y.temperature; });
    if (pa.length !== pb.length) return false;
    if ((a.responseTime || 0) !== (b.responseTime || 0)) return false;
    if ((a.loweringDelay || 0) !== (b.loweringDelay || 0)) return false;
    if ((a.highTemperatureProtection !== false) !== (b.highTemperatureProtection !== false)) return false;
    for (var i = 0; i < pa.length; i++) {
      if (Math.round(pa[i].temperature) !== Math.round(pb[i].temperature)) return false;
      if (Math.round(pa[i].rpm) !== Math.round(pb[i].rpm)) return false;
    }
    return true;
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

  function thermalBadgeInfo(temp, levels) {
    if (temp >= 85) return { variant: 'error', label: levels.critical };
    if (temp >= 75) return { variant: 'warning', label: levels.hot };
    if (temp >= 60) return { variant: 'info', label: levels.warm };
    return { variant: 'success', label: levels.cool };
  }

  function InteractiveCurveSvg(props) {
    var points = props.points || [];
    var minRPM = props.minRPM || 1200;
    var maxRPM = props.maxRPM || 5800;
    var currentTemp = props.currentTemp || 0;
    var accent = props.accent || '#3b82f6';
    var disabled = props.disabled;
    var selectedIdx = typeof props.selectedIdx === 'number' ? props.selectedIdx : -1;
    var onSelectIdx = props.onSelectIdx;
    var onChange = props.onChange;
    var t = props.t;

    var svgRef = React.useRef(null);
    var dragIdxState = React.useState(-1);
    var dragIdx = dragIdxState[0];
    var setDragIdx = dragIdxState[1];

    var hoverIdxState = React.useState(-1);
    var hoverIdx = hoverIdxState[0];
    var setHoverIdx = hoverIdxState[1];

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

    function updatePointBounded(idx, rawTemp, rawRpm) {
      if (disabled || idx < 0 || idx >= sorted.length) return;
      var minAllowedT = idx > 0 ? sorted[idx - 1].temperature + 3 : TEMP_MIN;
      var maxAllowedT = idx < sorted.length - 1 ? sorted[idx + 1].temperature - 3 : TEMP_MAX;
      var nextTemp = clamp(Math.round(rawTemp), minAllowedT, maxAllowedT);
      var nextRpm = clamp(Math.round(rawRpm / 100) * 100, minRPM, maxRPM);
      var updated = sorted.map(function (pt, i) {
        return i === idx ? { temperature: nextTemp, rpm: nextRpm } : { temperature: pt.temperature, rpm: pt.rpm };
      });
      onChange(updated);
    }

    function handlePointerMove(e) {
      if (dragIdx < 0 || disabled) return;
      var pt = clientToSvg(e.clientX, e.clientY);
      if (!pt) return;
      updatePointBounded(dragIdx, xToTemp(pt.x), yToRpm(pt.y, minRPM, maxRPM));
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
      if (sorted.some(function (item) { return Math.abs(item.temperature - newT) < 3; })) return;
      var next = sorted.concat([{ temperature: newT, rpm: newR }]);
      next.sort(function (a, b) { return a.temperature - b.temperature; });
      var newIdx = next.findIndex(function (item) { return item.temperature === newT; });
      onChange(next);
      if (onSelectIdx && newIdx >= 0) onSelectIdx(newIdx);
    }

    var bottomY = SVG_H - PAD_B;
    var leftEdgeX = PAD_L;
    var rightEdgeX = SVG_W - PAD_R;

    var polyPoints = '';
    var areaPath = '';
    var flatStartSegment = null;
    var flatEndSegment = null;

    if (sorted.length > 0) {
      var firstPt = sorted[0];
      var lastPt = sorted[sorted.length - 1];
      var firstX = tempToX(firstPt.temperature);
      var firstY = rpmToY(firstPt.rpm, minRPM, maxRPM);
      var lastX = tempToX(lastPt.temperature);
      var lastY = rpmToY(lastPt.rpm, minRPM, maxRPM);

      if (firstX > leftEdgeX + 2) {
        flatStartSegment = { x1: leftEdgeX, y1: firstY, x2: firstX, y2: firstY };
      }
      if (lastX < rightEdgeX - 2) {
        flatEndSegment = { x1: lastX, y1: lastY, x2: rightEdgeX, y2: lastY };
      }

      polyPoints = sorted.map(function (pt) {
        return tempToX(pt.temperature).toFixed(1) + ',' + rpmToY(pt.rpm, minRPM, maxRPM).toFixed(1);
      }).join(' ');

      areaPath = 'M ' + leftEdgeX.toFixed(1) + ',' + bottomY.toFixed(1) +
        ' L ' + leftEdgeX.toFixed(1) + ',' + firstY.toFixed(1) + ' ' +
        sorted.map(function (pt) {
          return 'L ' + tempToX(pt.temperature).toFixed(1) + ',' + rpmToY(pt.rpm, minRPM, maxRPM).toFixed(1);
        }).join(' ') +
        ' L ' + rightEdgeX.toFixed(1) + ',' + lastY.toFixed(1) +
        ' L ' + rightEdgeX.toFixed(1) + ',' + bottomY.toFixed(1) + ' Z';
    }

    var tempTicks = [40, 55, 70, 85, 100];
    var rpmTicks = [minRPM, Math.round((minRPM + maxRPM) / 2 / 100) * 100, maxRPM];
    var curX = currentTemp > 0 ? tempToX(currentTemp) : null;
    var curTargetRpm = currentTemp > 0 ? interpRpm(sorted, currentTemp, minRPM) : null;
    var curY = curTargetRpm !== null ? rpmToY(curTargetRpm, minRPM, maxRPM) : null;

    var activeTooltipIdx = dragIdx >= 0 ? dragIdx : hoverIdx;
    var tooltipPt = (activeTooltipIdx >= 0 && activeTooltipIdx < sorted.length) ? sorted[activeTooltipIdx] : null;
    var tipX = tooltipPt ? clamp(tempToX(tooltipPt.temperature), PAD_L + 48, SVG_W - PAD_R - 48) : 0;
    var tipY = tooltipPt ? Math.max(12, rpmToY(tooltipPt.rpm, minRPM, maxRPM) - 18) : 0;

    return h('div', { className: 'omen-svg-wrap' },
      h('svg', {
        ref: svgRef,
        viewBox: '0 0 ' + SVG_W + ' ' + SVG_H,
        className: 'omen-svg-canvas',
        onPointerMove: handlePointerMove,
        onPointerUp: handlePointerUp,
        onPointerLeave: function () { handlePointerUp(); setHoverIdx(-1); },
        onDoubleClick: handleDoubleClick,
      },
        h('text', { x: 6, y: PAD_T - 7, fontSize: 9.5, fontWeight: 600, fill: 'currentColor', fillOpacity: 0.5 }, t.curveUnitAxisRpm),
        h('text', { x: rightEdgeX, y: SVG_H - 10, textAnchor: 'end', fontSize: 9.5, fontWeight: 600, fill: 'currentColor', fillOpacity: 0.45 }, ''),
        rpmTicks.map(function (val) {
          var y = rpmToY(val, minRPM, maxRPM);
          return h('g', { key: 'r-' + val },
            h('line', { x1: PAD_L, y1: y, x2: rightEdgeX, y2: y, stroke: 'currentColor', strokeOpacity: 0.12, strokeDasharray: '3 3' }),
            h('text', { x: PAD_L - 6, y: y + 3, textAnchor: 'end', fontSize: 10, fill: 'currentColor', fillOpacity: 0.6 }, String(val))
          );
        }),
        tempTicks.map(function (val) {
          var x = tempToX(val);
          return h('g', { key: 't-' + val },
            h('line', { x1: x, y1: PAD_T, x2: x, y2: bottomY, stroke: 'currentColor', strokeOpacity: 0.1, strokeDasharray: '3 3' }),
            h('text', { x: x, y: SVG_H - 9, textAnchor: 'middle', fontSize: 10, fill: 'currentColor', fillOpacity: 0.6 }, val + '°C')
          );
        }),
        areaPath && h('path', { d: areaPath, fill: accent, fillOpacity: 0.13 }),
        flatStartSegment && h('line', {
          x1: flatStartSegment.x1, y1: flatStartSegment.y1, x2: flatStartSegment.x2, y2: flatStartSegment.y2,
          stroke: accent, strokeWidth: 2, strokeDasharray: '4 4', strokeOpacity: 0.6,
        }),
        flatEndSegment && h('line', {
          x1: flatEndSegment.x1, y1: flatEndSegment.y1, x2: flatEndSegment.x2, y2: flatEndSegment.y2,
          stroke: accent, strokeWidth: 2, strokeDasharray: '4 4', strokeOpacity: 0.6,
        }),
        polyPoints && h('polyline', {
          points: polyPoints, fill: 'none', stroke: accent, strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round',
        }),
        curX !== null && curY !== null && h('g', null,
          h('line', { x1: curX, y1: PAD_T, x2: curX, y2: bottomY, stroke: '#10b981', strokeWidth: 1.5, strokeDasharray: '4 3', strokeOpacity: 0.85 }),
          h('rect', { x: clamp(curX - 18, PAD_L, rightEdgeX - 36), y: 2, width: 36, height: 15, rx: 4, fill: '#10b981', fillOpacity: 0.18 }),
          h('text', { x: clamp(curX, PAD_L + 18, rightEdgeX - 18), y: 12.5, textAnchor: 'middle', fontSize: 9.5, fontWeight: 700, fill: '#10b981' }, Math.round(currentTemp) + '°C'),
          h('circle', { cx: curX, cy: curY, r: 4.5, fill: '#10b981', stroke: 'var(--card)', strokeWidth: 1.5 })
        ),
        sorted.map(function (pt, idx) {
          var cx = tempToX(pt.temperature);
          var cy = rpmToY(pt.rpm, minRPM, maxRPM);
          var isDragging = dragIdx === idx;
          var isSelected = selectedIdx === idx;
          return h('g', { key: idx },
            isSelected && h('circle', {
              cx: cx, cy: cy, r: 9.5, fill: accent, fillOpacity: 0.18,
              stroke: accent, strokeOpacity: 0.45, strokeWidth: 1,
            }),
            h('circle', {
              cx: cx, cy: cy, r: isDragging ? 7 : isSelected ? 6 : 5,
              fill: isDragging || isSelected ? '#ffffff' : accent,
              stroke: accent, strokeWidth: 2.25,
              className: 'omen-curve-point',
              onPointerEnter: function () { setHoverIdx(idx); },
              onPointerLeave: function () { if (hoverIdx === idx) setHoverIdx(-1); },
              onPointerDown: function (e) {
                if (disabled) return;
                e.preventDefault();
                if (onSelectIdx) onSelectIdx(idx);
                if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
                setDragIdx(idx);
              },
            })
          );
        }),
        tooltipPt && h('g', { style: { pointerEvents: 'none' } },
          h('rect', {
            x: tipX - 46, y: tipY - 12, width: 92, height: 18, rx: 5,
            fill: 'var(--card)', stroke: accent, strokeWidth: 1,
          }),
          h('text', {
            x: tipX, y: tipY + 0.5, textAnchor: 'middle', fontSize: 10, fontWeight: 700, fill: 'var(--foreground)',
          }, Math.round(tooltipPt.temperature) + '°C · ' + Math.round(tooltipPt.rpm))
        )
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

    var selectedPtState = React.useState({ cpu: 0, gpu: 0 });
    var selectedPtIdx = selectedPtState[0];
    var setSelectedPtIdx = selectedPtState[1];

    var advOpenState = React.useState({ cpu: false, gpu: false });
    var advancedOpen = advOpenState[0];
    var setAdvancedOpen = advOpenState[1];

    var cpuPowerDraftState = React.useState(null);
    var cpuPowerDraft = cpuPowerDraftState[0];
    var setCpuPowerDraft = cpuPowerDraftState[1];

    var busyState = React.useState('');
    var pendingMethod = busyState[0];
    var setPendingMethod = busyState[1];

    var sidecarLogsState = React.useState([]);
    var sidecarLogs = sidecarLogsState[0];
    var setSidecarLogs = sidecarLogsState[1];

    var heroMenuOpenState = React.useState(false);
    var heroMenuOpen = heroMenuOpenState[0];
    var setHeroMenuOpen = heroMenuOpenState[1];
    var heroMenuRef = React.useRef(null);

    var showDiagState = React.useState(false);
    var showDiag = showDiagState[0];
    var setShowDiag = showDiagState[1];

    var curveViewState = React.useState('both');
    var curveView = curveViewState[0];
    var setCurveView = curveViewState[1];

    var scanStateHook = React.useState({ active: false, message: '', progressPct: 0 });
    var scanState = scanStateHook[0];
    var setScanState = scanStateHook[1];
    var scanAbortRef = React.useRef(null);
    var ambientRef = React.useRef(-56);

    React.useEffect(function () {
      return function () {
        if (scanAbortRef.current) {
          scanAbortRef.current.aborted = true;
          if (typeof scanAbortRef.current.onAbort === 'function') {
            scanAbortRef.current.onAbort();
          }
          void host.invoke('probe-scan-step', { restore: true }).catch(function () {});
        }
      };
    }, [host]);

    React.useEffect(function () {
      if (!heroMenuOpen) return undefined;
      function onMouseDown(e) {
        if (heroMenuRef.current && !heroMenuRef.current.contains(e.target)) {
          setHeroMenuOpen(false);
        }
      }
      function onKeyDown(e) {
        if (e.key === 'Escape') setHeroMenuOpen(false);
      }
      document.addEventListener('mousedown', onMouseDown);
      document.addEventListener('keydown', onKeyDown);
      return function () {
        document.removeEventListener('mousedown', onMouseDown);
        document.removeEventListener('keydown', onKeyDown);
      };
    }, [heroMenuOpen]);

    function syncDrafts(next, syncScope) {
      if (!next) return;
      if (syncScope === 'init') {
        setManualDraft(function (prev) { return prev || Object.assign({}, next.manual); });
        setCurveDraft(function (prev) {
          return prev || { cpu: cloneCurve(next.curves.cpu), gpu: cloneCurve(next.curves.gpu) };
        });
        if (next.hardwareControls && next.hardwareControls.cpuPower) {
          setCpuPowerDraft(function (prev) {
            return prev || {
              pl1Watts: next.hardwareControls.cpuPower.pl1Watts || 55,
              pl2Watts: next.hardwareControls.cpuPower.pl2Watts || 75,
            };
          });
        }
        return;
      }
      if (!syncScope) return;
      if (syncScope === 'all' || syncScope === 'manual') {
        setManualDraft(Object.assign({}, next.manual));
      }
      if (syncScope === 'all') {
        setCurveDraft({ cpu: cloneCurve(next.curves.cpu), gpu: cloneCurve(next.curves.gpu) });
      } else if (syncScope === 'cpu') {
        setCurveDraft(function (prev) {
          var base = prev || { cpu: cloneCurve(next.curves.cpu), gpu: cloneCurve(next.curves.gpu) };
          return { cpu: cloneCurve(next.curves.cpu), gpu: base.gpu };
        });
      } else if (syncScope === 'gpu') {
        setCurveDraft(function (prev) {
          var base = prev || { cpu: cloneCurve(next.curves.cpu), gpu: cloneCurve(next.curves.gpu) };
          return { cpu: base.cpu, gpu: cloneCurve(next.curves.gpu) };
        });
      }
      if ((syncScope === 'all' || syncScope === 'cpuPower') && next.hardwareControls && next.hardwareControls.cpuPower) {
        setCpuPowerDraft({
          pl1Watts: next.hardwareControls.cpuPower.pl1Watts || 55,
          pl2Watts: next.hardwareControls.cpuPower.pl2Watts || 75,
        });
      }
    }

    var loadStatus = React.useCallback(function () {
      return host.invoke('get-status').then(function (res) {
        setStatus(res);
        syncDrafts(res, 'init');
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
      if (activeTab === 'diagnostics' && showDiag) {
        void host.getLogs().then(setSidecarLogs).catch(function () {});
      }
    }, [activeTab, showDiag, host]);

    function runMethod(method, payload, syncScope) {
      setPendingMethod(method);
      return host.invoke(method, payload || {}).then(function (res) {
        setStatus(res);
        if (syncScope) {
          syncDrafts(res, syncScope);
        }
        return res;
      }).catch(function (err) {
        host.toast.error(err && err.message ? err.message : String(err));
      }).finally(function () {
        setPendingMethod('');
      });
    }

    if (!status) {
      return h(ui.Card, { padding: 'lg' }, t.loadingText);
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

    var cpuDirty = !curvesEqual(curves.cpu, status.curves.cpu);
    var gpuDirty = !curvesEqual(curves.gpu, status.curves.gpu);
    var anyCurveDirty = cpuDirty || gpuDirty;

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
        var base = prev || { cpu: cloneCurve(status.curves.cpu), gpu: cloneCurve(status.curves.gpu) };
        var nextTarget = Object.assign({}, base[target]);
        nextTarget[field] = value;
        var updated = { cpu: base.cpu, gpu: base.gpu };
        updated[target] = nextTarget;
        return updated;
      });
    }

    function revertCurve(target) {
      setCurveDraft(function (prev) {
        var base = prev || { cpu: cloneCurve(status.curves.cpu), gpu: cloneCurve(status.curves.gpu) };
        var updated = { cpu: base.cpu, gpu: base.gpu };
        updated[target] = cloneCurve(status.curves[target]);
        return updated;
      });
      setSelectedPtIdx(function (prev) {
        var copy = Object.assign({}, prev);
        copy[target] = 0;
        return copy;
      });
    }

    function saveBothCurves() {
      var seq = Promise.resolve();
      if (cpuDirty) {
        seq = seq.then(function () {
          return runMethod('set-fan-curve', { target: 'cpu', curve: curves.cpu }, 'cpu');
        });
      }
      if (gpuDirty) {
        seq = seq.then(function () {
          return runMethod('set-fan-curve', { target: 'gpu', curve: curves.gpu }, 'gpu');
        });
      }
      if (status.controlMode !== 'curve') {
        seq = seq.then(function () {
          return runMethod('set-control-mode', { mode: 'curve' }, false);
        });
      }
      return seq.then(function () {
        host.toast.success(t.curveGuide.dirtySavedToast);
      });
    }

    function supportTag(supported) {
      if (!isLive) return h(ui.Badge, { variant: 'info' }, t.supportBadge.preview);
      return h(ui.Badge, { variant: supported ? 'success' : 'default' },
        supported ? t.supportBadge.supported : t.supportBadge.unsupported);
    }

    var cpuLoadPct = Math.round(clamp((status.cpuRpm - minRpm) / Math.max(100, maxRpm - minRpm), 0, 1) * 100);
    var gpuLoadPct = Math.round(clamp((status.gpuRpm - minRpm) / Math.max(100, maxRpm - minRpm), 0, 1) * 100);
    var cpuTherm = thermalBadgeInfo(status.cpuTemp || 0, t.kpi.thermalLevels);
    var gpuTherm = thermalBadgeInfo(status.gpuTemp || 0, t.kpi.thermalLevels);

    var cpuCurveTargetRpm = interpRpm((curves.cpu && curves.cpu.points) || [], status.cpuTemp || 0, minRpm);
    var gpuCurveTargetRpm = interpRpm((curves.gpu && curves.gpu.points) || [], status.gpuTemp || 0, minRpm);
    var activeControlText = status.maxFan
      ? t.maxFanQuick
      : (t.strategies[status.controlMode] || status.controlMode);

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
              onClick: function () { void runMethod('set-ogh-mode', { mode: 'observe' }, 'all'); },
            }, t.banners.switchObserve),
            h(ui.Button, {
              variant: 'primary', size: 'sm', disabled: hasBusy,
              onClick: function () { void runMethod('set-ogh-mode', { mode: 'takeover' }, 'all'); },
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
              onClick: function () { void runMethod('set-ogh-mode', { mode: 'coexist' }, 'all'); },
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
      var curTemp = target === 'cpu' ? (status.cpuTemp || 0) : (status.gpuTemp || 0);
      var curTargetRpm = target === 'cpu' ? cpuCurveTargetRpm : gpuCurveTargetRpm;
      var activeCurve = status.controlActive && status.controlMode === 'curve';
      var isDirty = target === 'cpu' ? cpuDirty : gpuDirty;
      var sortedPts = (curve.points || []).slice().sort(function (a, b) { return a.temperature - b.temperature; });

      var safeSelIdx = sortedPts.length > 0 ? clamp(selectedPtIdx[target] || 0, 0, sortedPts.length - 1) : -1;
      var selPt = safeSelIdx >= 0 ? sortedPts[safeSelIdx] : null;
      var minPtTemp = safeSelIdx > 0 ? sortedPts[safeSelIdx - 1].temperature + 3 : TEMP_MIN;
      var maxPtTemp = safeSelIdx >= 0 && safeSelIdx < sortedPts.length - 1 ? sortedPts[safeSelIdx + 1].temperature - 3 : TEMP_MAX;
      var otherTarget = target === 'cpu' ? 'gpu' : 'cpu';
      var otherName = target === 'cpu' ? 'GPU' : 'CPU';
      var isAdvExpanded = Boolean(advancedOpen[target]);

      function selectNode(idx) {
        setSelectedPtIdx(function (prev) {
          var next = Object.assign({}, prev);
          next[target] = idx;
          return next;
        });
      }

      function addGapPoint() {
        if (sortedPts.length >= 9) return;
        var bestTemp = 62;
        if (sortedPts.length >= 2) {
          var bestGap = -1;
          for (var i = 1; i < sortedPts.length; i++) {
            var gap = sortedPts[i].temperature - sortedPts[i - 1].temperature;
            if (gap > bestGap) {
              bestGap = gap;
              bestTemp = Math.round((sortedPts[i - 1].temperature + sortedPts[i].temperature) / 2);
            }
          }
          if (bestGap < 6 && sortedPts[sortedPts.length - 1].temperature <= TEMP_MAX - 6) {
            bestTemp = Math.min(TEMP_MAX, sortedPts[sortedPts.length - 1].temperature + 5);
          } else if (bestGap < 6 && sortedPts[0].temperature >= TEMP_MIN + 6) {
            bestTemp = Math.max(TEMP_MIN, sortedPts[0].temperature - 5);
          }
        }
        if (sortedPts.some(function (p) { return Math.abs(p.temperature - bestTemp) < 3; })) return;
        var newRpm = interpRpm(sortedPts, bestTemp, minRpm);
        var nextPts = sortedPts.concat([{ temperature: bestTemp, rpm: newRpm }]);
        nextPts.sort(function (a, b) { return a.temperature - b.temperature; });
        var insertedIdx = nextPts.findIndex(function (p) { return p.temperature === bestTemp; });
        updateCurveField(target, 'points', nextPts);
        if (insertedIdx >= 0) selectNode(insertedIdx);
      }

      function removeSelectedPoint() {
        if (sortedPts.length <= 2 || safeSelIdx < 0) return;
        var nextPts = sortedPts.slice();
        nextPts.splice(safeSelIdx, 1);
        updateCurveField(target, 'points', nextPts);
        selectNode(clamp(safeSelIdx, 0, nextPts.length - 1));
      }

      var protectText = curve.highTemperatureProtection !== false ? t.protectOnShort : t.protectOffShort;
      var advSummary = t.advancedCurveSummary
        .replace('{{up}}', String(curve.responseTime !== undefined ? curve.responseTime : 2))
        .replace('{{down}}', String(curve.loweringDelay !== undefined ? curve.loweringDelay : 5))
        .replace('{{protect}}', protectText);

      return h(ui.Card, { key: target, padding: 'md', className: 'omen-stack' },
        h('div', { className: 'omen-card-head' },
          h('div', { className: 'omen-title-row' },
            h(icons.fan, { size: 15 }),
            h('span', { className: 'omen-row-title' }, label),
            isDirty && h(ui.Badge, { variant: 'warning' }, t.unsavedTag)
          ),
          h(ui.Badge, { variant: 'info' },
            t.liveTargetBadge
              .replace('{{temp}}', String(Math.round(curTemp)))
              .replace('{{rpm}}', String(Math.round(curTargetRpm)))
          )
        ),

        h('div', { className: 'omen-card-head' },
          h('div', { className: 'omen-btn-group' },
            ['quiet', 'balanced', 'aggressive'].map(function (presetKey) {
              return h(ui.Button, {
                key: presetKey,
                variant: 'ghost',
                size: 'sm',
                disabled: hasBusy,
                onClick: function () {
                  void runMethod('reset-fan-curve', { target: target, preset: presetKey }, target).then(function () {
                    selectNode(0);
                  });
                },
              }, t.presets[presetKey]);
            })
          ),
          h(ui.Button, {
            variant: 'outline',
            size: 'sm',
            icon: h(icons.link, { size: 13 }),
            disabled: hasBusy,
            onClick: function () {
              var cloned = cloneCurve(curve);
              setCurveDraft(function (prev) {
                var base = prev || { cpu: cloneCurve(status.curves.cpu), gpu: cloneCurve(status.curves.gpu) };
                var next = { cpu: base.cpu, gpu: base.gpu };
                next[otherTarget] = cloned;
                return next;
              });
              host.toast.success(t.curveGuide.copiedToast.replace('{{target}}', otherName));
            },
          }, t.syncToOther[target])
        ),

        h(InteractiveCurveSvg, {
          points: curve.points,
          minRPM: minRpm,
          maxRPM: maxRpm,
          currentTemp: curTemp,
          accent: accentColor,
          disabled: hasBusy,
          selectedIdx: safeSelIdx,
          onSelectIdx: selectNode,
          onChange: function (pts) { updateCurveField(target, 'points', pts); },
          t: t,
        }),

        h('div', { className: 'omen-curve-chips' },
          sortedPts.map(function (pt, idx) {
            return h('button', {
              key: idx,
              type: 'button',
              className: 'omen-pt-chip',
              'data-selected': safeSelIdx === idx ? 'true' : 'false',
              onClick: function () { selectNode(idx); },
            }, Math.round(pt.temperature) + '°C → ' + Math.round(pt.rpm));
          }),
          h(ui.Button, {
            variant: 'outline',
            size: 'sm',
            icon: h(icons.plus, { size: 12 }),
            disabled: hasBusy || sortedPts.length >= 9,
            onClick: addGapPoint,
          }, t.addPoint)
        ),

        selPt && h('div', { className: 'omen-node-editor' },
          h('span', { className: 'omen-node-tag' },
            t.nodeLabel.replace('{{index}}', String(safeSelIdx + 1)) + ' / ' + sortedPts.length),
          h(ui.NumberInput, {
            label: t.nodeTempLabel,
            value: Math.round(selPt.temperature),
            min: minPtTemp, max: maxPtTemp, step: 1, suffix: '°C',
            disabled: hasBusy,
            onChange: function (val) {
              var boundedT = clamp(Math.round(val), minPtTemp, maxPtTemp);
              var nextPts = sortedPts.map(function (p, i) {
                return i === safeSelIdx ? { temperature: boundedT, rpm: p.rpm } : { temperature: p.temperature, rpm: p.rpm };
              });
              updateCurveField(target, 'points', nextPts);
            },
          }),
          h(ui.NumberInput, {
            label: t.nodeRpmLabel,
            value: Math.round(selPt.rpm),
            min: minRpm, max: maxRpm, step: 100, suffix: 'RPM',
            disabled: hasBusy,
            onChange: function (val) {
              var boundedR = clamp(Math.round(val / 100) * 100, minRpm, maxRpm);
              var nextPts = sortedPts.map(function (p, i) {
                return i === safeSelIdx ? { temperature: p.temperature, rpm: boundedR } : { temperature: p.temperature, rpm: p.rpm };
              });
              updateCurveField(target, 'points', nextPts);
            },
          }),
          h(ui.Button, {
            variant: 'ghost', size: 'sm',
            icon: h(icons.trash, { size: 13 }),
            disabled: hasBusy || sortedPts.length <= 2,
            onClick: removeSelectedPoint,
          }, t.removePoint)
        ),

        h('button', {
          type: 'button',
          className: 'omen-disclosure-btn',
          onClick: function () {
            setAdvancedOpen(function (prev) {
              var next = Object.assign({}, prev);
              next[target] = !prev[target];
              return next;
            });
          },
        },
          h('span', null, (isAdvExpanded ? '▾ ' : '▸ ') + t.advancedCurveTitle),
          h('span', { className: 'omen-disclosure-summary' }, advSummary)
        ),

        isAdvExpanded && h('div', { className: 'omen-stack' },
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
          )
        ),

        h('div', { className: 'omen-footer-row' },
          h(ui.Button, {
            variant: 'outline', size: 'sm',
            disabled: hasBusy || !isDirty,
            onClick: function () { revertCurve(target); },
          }, t.revertBtn),
          h(ui.Button, {
            variant: 'primary', size: 'sm',
            loading: pendingMethod === 'set-fan-curve',
            disabled: hasBusy || isObserveMode,
            onClick: function () {
              void runMethod('set-fan-curve', { target: target, curve: curve }, target).then(function () {
                if (status.controlMode !== 'curve') {
                  return runMethod('set-control-mode', { mode: 'curve' }, false);
                }
              }).then(function () {
                host.toast.success(t.curveGuide.dirtySavedToast);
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
            h('div', { className: 'omen-menu', ref: heroMenuRef },
              h(ui.Button, {
                variant: 'outline',
                size: 'sm',
                'aria-label': t.moreActions,
                disabled: hasBusy,
                icon: icons.moreHorizontal ? h(icons.moreHorizontal, { size: 15 }) : undefined,
                onClick: function () { setHeroMenuOpen(function (v) { return !v; }); },
              }, icons.moreHorizontal ? null : '⋯'),
              heroMenuOpen && h('div', { className: 'omen-menu-panel', role: 'menu' },
                h('button', {
                  type: 'button',
                  role: 'menuitem',
                  className: 'omen-menu-item',
                  disabled: hasBusy || isObserveMode,
                  onClick: function () {
                    setHeroMenuOpen(false);
                    void runMethod('restore-auto', {}, 'all');
                  },
                }, h(icons.rotateCcw, { size: 14 }), h('span', null, t.restoreAuto)),
                h('button', {
                  type: 'button',
                  role: 'menuitem',
                  className: 'omen-menu-item',
                  disabled: hasBusy,
                  onClick: function () {
                    setHeroMenuOpen(false);
                    void runMethod('refresh-hardware', {}, 'all');
                  },
                }, h(icons.refreshCw, { size: 14 }), h('span', null, t.refresh))
              )
            )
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
            ),
            h(ui.Badge, { variant: cpuTherm.variant }, cpuTherm.label)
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
            ),
            h(ui.Badge, { variant: gpuTherm.variant }, gpuTherm.label)
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill', style: { width: clamp(status.gpuTemp, 0, 100) + '%', backgroundColor: tempBarColor(status.gpuTemp) } })
          ),
          h('div', { className: 'omen-kpi-meta' }, status.gpuModel || t.kpi.idleGpu)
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
            )
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill', style: { width: cpuLoadPct + '%' } })
          ),
          h('div', { className: 'omen-kpi-meta' }, t.kpi.controlLabelPrefix + activeControlText)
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
            )
          ),
          h('div', { className: 'omen-bar-track' },
            h('div', { className: 'omen-bar-fill', style: { width: gpuLoadPct + '%' } })
          ),
          h('div', { className: 'omen-kpi-meta' },
            status.maxFan ? t.maxFanQuick : (status.rpmEstimated ? t.kpi.estimated : t.kpi.tachDirect)
          )
        )
      ),

      h('div', { className: 'omen-tabs', role: 'tablist' },
        [
          { id: 'overview', icon: icons.zap, label: t.tabs.overview },
          { id: 'curves', icon: icons.sliders, label: t.tabs.curves },
          { id: 'joint', icon: icons.link || icons.activity, label: t.tabs.joint },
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
                disabled: hasBusy || isObserveMode,
                onClick: function () { void runMethod('set-thermal-mode', { mode: m.key }, 'all'); },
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
                    onClick: function () { void runMethod('set-control-mode', { mode: strat }, false); },
                  }, t.strategies[strat]);
                })
              )
            ),
            h('div', { className: 'omen-callout' },
              h('span', null,
                status.controlMode === 'curve'
                  ? ('CPU ' + Math.round(status.cpuTemp || 0) + '°C → ' + cpuCurveTargetRpm + ' RPM · GPU ' + Math.round(status.gpuTemp || 0) + '°C → ' + gpuCurveTargetRpm + ' RPM')
                  : (t.strategyHints[status.controlMode] || '')
              ),
              status.controlMode === 'curve' && h(ui.Button, {
                variant: 'outline', size: 'sm',
                onClick: function () { setActiveTab('curves'); },
              }, t.editCurvesLink)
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
                  onChange: function (val) { void runMethod('set-ogh-mode', { mode: String(val) }, false); },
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
                onClick: function () { void runMethod('set-manual-fan', manual, 'manual'); },
              }, status.controlMode === 'manual' ? t.applyManual : t.applyManualAndSwitch)
            ),
            isObserveMode && h('div', { className: 'omen-card-desc' }, t.observeDisabledHint)
          )
        )
      ),

      activeTab === 'curves' && h('div', { className: 'omen-stack' },
        h(ui.Card, { padding: 'md', className: 'omen-curve-bar' },
          h('div', { className: 'omen-curve-status-row' },
            h('div', { className: 'omen-curve-status' },
              h('span', { className: 'omen-dot', 'data-state': (status.controlActive && status.controlMode === 'curve') ? 'active' : 'standby' }),
              h('span', null,
                (status.controlActive && status.controlMode === 'curve')
                  ? t.curveGuide.activeStatus
                  : t.curveGuide.standbyStatus.replace('{{mode}}', t.strategies[status.controlMode] || status.controlMode)
              )
            ),
            h('div', { className: 'omen-btn-group' },
              h('div', { className: 'omen-segmented' },
                ['both', 'cpu', 'gpu'].map(function (viewKey) {
                  return h('button', {
                    key: viewKey,
                    type: 'button',
                    className: 'omen-seg-btn',
                    'data-active': curveView === viewKey ? 'true' : 'false',
                    onClick: function () { setCurveView(viewKey); },
                  }, t.curveView[viewKey]);
                })
              ),
              anyCurveDirty && h(ui.Button, {
                variant: 'outline', size: 'sm', disabled: hasBusy,
                onClick: function () {
                  setCurveDraft({ cpu: cloneCurve(status.curves.cpu), gpu: cloneCurve(status.curves.gpu) });
                },
              }, t.curveGuide.revertAll),
              anyCurveDirty && h(ui.Button, {
                variant: 'primary', size: 'sm',
                loading: pendingMethod === 'set-fan-curve',
                disabled: hasBusy || isObserveMode,
                onClick: function () { void saveBothCurves(); },
              }, t.curveGuide.saveAll),
              (!anyCurveDirty && status.controlMode !== 'curve') && h(ui.Button, {
                variant: 'primary', size: 'sm',
                loading: pendingMethod === 'set-control-mode',
                disabled: hasBusy || isObserveMode,
                onClick: function () { void runMethod('set-control-mode', { mode: 'curve' }, false); },
              }, t.curveGuide.activateNow)
            )
          ),
          h('div', { className: 'omen-curve-legend' },
            h('span', null, t.curveGuide.hint),
            h('div', { className: 'omen-legend-items' },
              h('span', { className: 'omen-legend-item' },
                h('span', { className: 'omen-legend-swatch', style: { background: '#3b82f6' } }),
                t.curveGuide.legendTarget
              ),
              h('span', { className: 'omen-legend-item' },
                h('span', { className: 'omen-legend-swatch', style: { background: '#10b981' } }),
                t.curveGuide.legendLive
              ),
              h('span', { className: 'omen-legend-item' },
                h('span', { className: 'omen-legend-swatch', style: { borderTop: '2px dashed #64748b', height: 0 } }),
                t.curveGuide.legendFlat
              )
            )
          )
        ),
        h('div', { className: 'omen-curve-grid', 'data-cols': curveView === 'both' ? '2' : '1' },
          curveView !== 'gpu' && renderCurveCard('cpu', t.curveCpu, '#3b82f6'),
          curveView !== 'cpu' && renderCurveCard('gpu', t.curveGpu, '#8b5cf6')
        )
      ),

      activeTab === 'joint' && (function () {
        var cooler = status.cooler || { connected: false, rpm: 0 };
        var lut = status.acousticLut || { laptopPoints: [], coolerPoints: [], source: 'default' };
        var jc = status.jointConfig || { enabled: false, laptopWeight: 50, maxDeltaRpm: 1200, noiseOffsetDb: 0, followCooler: true, mode: 'noise-match', externalHookBiasRpm: 0, protocolVersion: 1 };
        var js = status.jointStatus || { active: false, coolerNoiseDb: 0, laptopNoiseDb: 0, noiseDiffDb: 0, noiseMatchedRPM: 0, appliedDeltaCpu: 0, appliedDeltaGpu: 0 };

        var diffAbs = Math.abs(js.noiseDiffDb || 0);
        var diffLabel = t.joint.diffMatched;
        var diffVariant = 'success';
        if (diffAbs > 1.5) {
          if ((js.noiseDiffDb || 0) > 0) {
            diffLabel = t.joint.diffLaptopLouder.replace('{{db}}', diffAbs.toFixed(1));
            diffVariant = 'warning';
          } else {
            diffLabel = t.joint.diffCoolerLouder.replace('{{db}}', diffAbs.toFixed(1));
            diffVariant = 'info';
          }
        }

        function saveJointPatch(patch) {
          var nextCfg = Object.assign({}, jc, patch);
          void runMethod('set-joint-learning', nextCfg, false);
        }

        function stopScan() {
          if (scanAbortRef.current) {
            scanAbortRef.current.aborted = true;
            if (typeof scanAbortRef.current.onAbort === 'function') {
              scanAbortRef.current.onAbort();
            }
          }
        }

        function startLaptopScan() {
          if (scanState.active || hasBusy || isObserveMode) return;
          var ctrl = { aborted: false, onAbort: null };
          scanAbortRef.current = ctrl;
          var stepRpms = [];
          for (var i = 0; i < 5; i++) {
            stepRpms.push(Math.round((minRpm + (maxRpm - minRpm) * i / 4) / 100) * 100);
          }

          setScanState({ active: true, message: t.joint.scanAmbient, progressPct: 5 });
          sampleMicDbfs(1600, ctrl).then(function (ambDb) {
            ambientRef.current = ambDb;
            var recorded = [];
            var chain = Promise.resolve();
            stepRpms.forEach(function (rpmVal, idx) {
              chain = chain.then(function () {
                if (ctrl.aborted) throw new Error('aborted');
                setScanState({
                  active: true,
                  message: t.joint.scanStep
                    .replace('{{cur}}', String(idx + 1))
                    .replace('{{total}}', String(stepRpms.length))
                    .replace('{{rpm}}', String(rpmVal)),
                  progressPct: Math.round(((idx + 0.5) / stepRpms.length) * 90),
                });
                return host.invoke('probe-scan-step', { rpm: rpmVal, restore: false });
              }).then(function () {
                return delayMs(2000, ctrl);
              }).then(function () {
                return sampleMicDbfs(1100, ctrl);
              }).then(function (stepDb) {
                var relDb = Math.max(1.5, Math.min(45, Math.round((stepDb - ambDb + 3.0) * 10) / 10));
                if (recorded.length > 0 && relDb < recorded[recorded.length - 1].noiseDb) {
                  relDb = Math.round((recorded[recorded.length - 1].noiseDb + 0.8) * 10) / 10;
                }
                recorded.push({ rpm: rpmVal, noiseDb: relDb });
              });
            });
            return chain.then(function () { return recorded; });
          }).then(function (recorded) {
            return runMethod('save-acoustic-lut', {
              ambientDb: lut.ambientDb || 34,
              laptopPoints: recorded,
              coolerPoints: lut.coolerPoints || [],
              source: 'scanned',
            }, false).then(function () {
              host.toast.success(t.joint.scanDone.replace('{{count}}', String(recorded.length)));
            });
          }).catch(function (err) {
            if (err && err.message !== 'aborted') {
              host.toast.error(t.joint.micError);
            }
          }).finally(function () {
            scanAbortRef.current = null;
            setScanState({ active: false, message: '', progressPct: 0 });
            void runMethod('probe-scan-step', { restore: true }, 'all');
          });
        }

        function sampleCoolerNoisePoint() {
          if (scanState.active || hasBusy) return;
          var targetCoolerRpm = cooler.connected && cooler.rpm > 0 ? cooler.rpm : (isLive ? 0 : 2400);
          if (targetCoolerRpm <= 0) {
            host.toast.error(t.joint.needCoolerForPoint);
            return;
          }
          if (cooler.speedUnit === 'percent' && targetCoolerRpm <= 100) {
            targetCoolerRpm = Math.round((1200 + (targetCoolerRpm / 100) * 3800) / 100) * 100;
          }
          var ctrl = { aborted: false, onAbort: null };
          scanAbortRef.current = ctrl;
          setScanState({ active: true, message: t.joint.scanAmbient, progressPct: 45 });
          sampleMicDbfs(1500, ctrl).then(function (stepDb) {
            var relDb = Math.max(1.5, Math.min(45, Math.round((stepDb - ambientRef.current + 3.0) * 10) / 10));
            return runMethod('record-cooler-noise-point', { rpm: targetCoolerRpm, noiseDb: relDb }, false).then(function () {
              host.toast.success(t.joint.scanCoolerDone
                .replace('{{rpm}}', String(targetCoolerRpm))
                .replace('{{db}}', relDb.toFixed(1)));
            });
          }).catch(function (err) {
            if (err && err.message !== 'aborted') {
              host.toast.error(t.joint.micError);
            }
          }).finally(function () {
            scanAbortRef.current = null;
            setScanState({ active: false, message: '', progressPct: 0 });
          });
        }

        var avgLaptopRpm = Math.round(((status.cpuRpm || 0) + (status.gpuRpm || 0)) / 2);
        var avgDelta = Math.round(((js.appliedDeltaCpu || 0) + (js.appliedDeltaGpu || 0)) / 2);
        var coolerStatusText = cooler.connected
          ? (t.joint.coolerConnected + ' · ' + cooler.rpm + (cooler.speedUnit === 'percent' ? '%' : ' RPM'))
          : (!isLive ? t.joint.coolerStandby : t.joint.coolerOffline);
        var sourceLabel = lut.source === 'scanned'
          ? t.joint.sourceScanned
          : lut.source === 'calibrated'
            ? t.joint.sourceCalibrated
            : t.joint.sourceDefault;

        return h('div', { className: 'omen-stack' },
          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-head' },
              h('span', { className: 'omen-card-title' }, h(icons.activity, { size: 15 }), t.joint.overviewTitle),
              h(ui.Badge, { variant: js.active ? 'success' : 'default' }, js.reason || '-')
            ),
            h('div', { className: 'omen-joint-trio' },
              h('div', { className: 'omen-joint-panel' },
                h('div', { className: 'omen-probe-label' }, t.joint.laptopSide),
                h('div', { className: 'omen-kpi-value-row' },
                  h('span', { className: 'omen-kpi-value' }, avgLaptopRpm),
                  h('span', { className: 'omen-kpi-unit' }, 'RPM · ' + (js.laptopNoiseDb || 0).toFixed(1) + ' dB')
                ),
                h('div', { className: 'omen-card-desc' }, 'CPU ' + (status.cpuRpm || 0) + ' / GPU ' + (status.gpuRpm || 0) + ' RPM')
              ),
              h('div', { className: 'omen-joint-mid' },
                h(ui.Badge, { variant: diffVariant }, diffLabel),
                h('div', { className: 'omen-card-desc' },
                  t.joint.matchedHint
                    .replace('{{rpm}}', String(js.noiseMatchedRpm || 0))
                    .replace('{{delta}}', (avgDelta >= 0 ? '+' : '') + avgDelta + ' RPM')
                )
              ),
              h('div', { className: 'omen-joint-panel' },
                h('div', { className: 'omen-probe-label' }, t.joint.coolerSide),
                h('div', { className: 'omen-kpi-value-row' },
                  h('span', { className: 'omen-kpi-value' }, cooler.connected ? cooler.rpm : (!isLive ? 2400 : 0)),
                  h('span', { className: 'omen-kpi-unit' }, (cooler.speedUnit === 'percent' && cooler.connected ? '%' : 'RPM') + ' · ' + (js.coolerNoiseDb || 0).toFixed(1) + ' dB')
                ),
                h('div', { className: 'omen-card-desc' }, coolerStatusText)
              )
            )
          ),

          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-title' }, h(icons.sliders, { size: 15 }), t.joint.controlTitle),
            h('div', { className: 'omen-card-desc' }, t.joint.controlDesc),
            h('div', { className: 'omen-control-row' },
              h('span', { className: 'omen-row-title' }, t.joint.enableLabel),
              h(ui.ToggleSwitch, {
                enabled: Boolean(jc.enabled),
                disabled: hasBusy || isObserveMode,
                size: 'sm',
                color: 'blue',
                onChange: function (enabled) { saveJointPatch({ enabled: enabled }); },
              })
            ),
            h('div', { className: 'omen-control-row' },
              h('span', { className: 'omen-row-title' }, t.joint.followLabel),
              h(ui.ToggleSwitch, {
                enabled: Boolean(jc.followCooler),
                disabled: hasBusy || isObserveMode,
                size: 'sm',
                color: 'blue',
                onChange: function (followCooler) { saveJointPatch({ followCooler: followCooler }); },
              })
            ),
            h('div', { className: 'omen-slider-row' },
              h(ui.Slider, {
                label: t.joint.weightLabel.replace('{{w}}', String(jc.laptopWeight)),
                value: jc.laptopWeight,
                min: 0, max: 100, step: 5, suffix: '%',
                disabled: hasBusy || isObserveMode,
                onChange: function (v) { saveJointPatch({ laptopWeight: v }); },
              }),
              h(ui.NumberInput, {
                value: jc.laptopWeight,
                min: 0, max: 100, step: 5, suffix: '%',
                disabled: hasBusy || isObserveMode,
                onChange: function (v) { saveJointPatch({ laptopWeight: v }); },
              })
            ),
            h('div', { className: 'omen-btn-group' },
              [
                { w: 25, label: t.joint.presets.quietLaptop },
                { w: 50, label: t.joint.presets.balanced },
                { w: 75, label: t.joint.presets.perfLaptop },
              ].map(function (p) {
                return h(ui.Button, {
                  key: p.w,
                  variant: jc.laptopWeight === p.w ? 'primary' : 'outline',
                  size: 'sm',
                  disabled: hasBusy || isObserveMode,
                  onClick: function () { saveJointPatch({ laptopWeight: p.w }); },
                }, p.label);
              })
            ),
            h('div', { className: 'omen-card-desc' }, t.joint.weightHint),
            h('div', { className: 'omen-curve-options' },
              h(ui.NumberInput, {
                label: t.joint.maxDeltaLabel,
                value: jc.maxDeltaRpm,
                min: 200, max: 3000, step: 100, suffix: 'RPM',
                disabled: hasBusy || isObserveMode,
                onChange: function (v) { saveJointPatch({ maxDeltaRpm: v }); },
              }),
              h(ui.NumberInput, {
                label: t.joint.noiseOffsetLabel,
                value: jc.noiseOffsetDb,
                min: -12, max: 12, step: 1, suffix: 'dB',
                disabled: hasBusy || isObserveMode,
                onChange: function (v) { saveJointPatch({ noiseOffsetDb: v }); },
              })
            ),
            h('div', { className: 'omen-card-desc' },
              t.joint.protocolHint
                .replace('{{ver}}', String(jc.protocolVersion || 1))
                .replace('{{bias}}', String(jc.externalHookBiasRpm || 0))
            )
          ),

          h(ui.Card, { padding: 'md', className: 'omen-stack' },
            h('div', { className: 'omen-card-head' },
              h('span', { className: 'omen-card-title' }, h(icons.sparkles, { size: 15 }), t.joint.lutTitle),
              h(ui.Badge, { variant: lut.source === 'default' ? 'default' : 'success' }, sourceLabel)
            ),
            h('div', { className: 'omen-card-desc' }, t.joint.lutDesc),
            h('div', { className: 'omen-btn-group' },
              scanState.active ? h(ui.Button, {
                variant: 'danger', size: 'sm',
                onClick: stopScan,
              }, t.joint.scanStop) : h(ui.Button, {
                variant: 'primary', size: 'sm',
                disabled: hasBusy || isObserveMode,
                onClick: startLaptopScan,
              }, t.joint.scanStart),
              h(ui.Button, {
                variant: 'outline', size: 'sm',
                disabled: scanState.active || hasBusy,
                onClick: sampleCoolerNoisePoint,
              }, t.joint.scanCooler),
              h(ui.Button, {
                variant: 'ghost', size: 'sm',
                disabled: scanState.active || hasBusy,
                onClick: function () { void runMethod('reset-acoustic-lut', {}, false); },
              }, t.joint.resetLut)
            ),
            scanState.active && h('div', { className: 'omen-stack' },
              h('div', { className: 'omen-card-desc' }, scanState.message),
              h('div', { className: 'omen-bar-track' },
                h('div', { className: 'omen-bar-fill', style: { width: clamp(scanState.progressPct, 0, 100) + '%' } })
              )
            ),
            h('div', { className: 'omen-lut-grid' },
              [
                { title: t.joint.colLaptop, rows: lut.laptopPoints || [] },
                { title: t.joint.colCooler, rows: lut.coolerPoints || [] },
              ].map(function (tbl) {
                return h('div', { key: tbl.title, className: 'omen-table-wrap' },
                  h('table', { className: 'omen-table' },
                    h('thead', null,
                      h('tr', null,
                        h('th', { colSpan: 2 }, tbl.title)
                      ),
                      h('tr', null,
                        h('th', null, t.joint.rpmCol),
                        h('th', null, t.joint.dbCol)
                      )
                    ),
                    h('tbody', null,
                      tbl.rows.map(function (pt, idx) {
                        return h('tr', { key: idx },
                          h('td', { className: 'omen-mono' }, pt.rpm + ' RPM'),
                          h('td', { className: 'omen-mono' }, Number(pt.noiseDb || 0).toFixed(1) + ' dB')
                        );
                      })
                    )
                  )
                );
              })
            )
          )
        );
      })(),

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
                  onClick: function () { void runMethod('set-gpu-power', { level: opt.key }, false); },
                }, opt.label);
              })
            ),
            h('div', { className: 'omen-pill-list' },
              h(ui.Badge, { variant: gpuPower.ppabLevel > 0 ? 'info' : 'default' },
                gpuPower.ppabLevel > 0 ? t.gpuPower.boostOn : t.gpuPower.boostOff),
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
                onClick: function () { void runMethod('reset-cpu-power', {}, 'cpuPower'); },
              }, t.cpuPower.reset),
              h(ui.Button, {
                variant: 'primary', size: 'sm',
                loading: pendingMethod === 'set-cpu-power',
                disabled: hasBusy || isObserveMode || (isLive && !cpuPower.supported),
                onClick: function () { void runMethod('set-cpu-power', cpuPowerEdit, 'cpuPower'); },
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
              { label: t.muxLabel, val: t.muxMap[hwCtrl.gpuMuxMode] || t.muxMap.unknown },
              {
                label: t.adapterLabel,
                val: (hwCtrl.adapterConnectedWatts ? hwCtrl.adapterConnectedWatts + 'W' : '-') +
                  ' / ' + ((status.wmiProbe && status.wmiProbe.adapterWatts) ? status.wmiProbe.adapterWatts + 'W' : '-'),
              },
              {
                label: t.ocpOtpLabel,
                val: (status.wmiProbe && (status.wmiProbe.ocpActive || status.wmiProbe.otpActive))
                  ? ((status.wmiProbe.ocpActive ? 'OCP ' : '') + (status.wmiProbe.otpActive ? 'OTP' : ''))
                  : t.ocpOtpOk,
              },
              {
                label: t.chassisTempLabel,
                val: hwCtrl.chassisTemp > 0 ? Math.round(hwCtrl.chassisTemp) + ' °C' : t.sensorUnavailable,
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
                onClick: function () { void runMethod('set-ogh-mode', { mode: mKey }, false); },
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
            h('div', null,
              h('div', { className: 'omen-card-title' }, h(icons.terminal, { size: 15 }), t.diagToggleTitle),
              h('div', { className: 'omen-card-desc' }, t.diagToggleDesc)
            ),
            h(ui.Button, {
              variant: 'outline', size: 'sm',
              onClick: function () { setShowDiag(function (v) { return !v; }); },
            }, showDiag ? t.diagHide : t.diagShow)
          )
        ),

        showDiag && h('div', { className: 'omen-stack' },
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
      )
    );
  }

  runtime.registerPage({
    id: 'omen-fan',
    hideDefaultHeader: true,
    component: OmenControlPage,
  });
})();
