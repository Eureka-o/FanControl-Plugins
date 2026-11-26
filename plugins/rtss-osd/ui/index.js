(function () {
  'use strict';

  var runtime = window.FanControlPluginHost;
  if (!runtime || runtime.version !== 1 || !runtime.React || !runtime.ui) {
    throw new Error('FanControlPluginHost v1 with native UI kit is required');
  }

  var React = runtime.React;
  var h = React.createElement;

  var RTSS_POS_MIN = -1000;
  var RTSS_POS_MAX = 1000;
  var CLICK_STEP = 2;
  var HOLD_DELAY_MS = 350;
  var HOLD_INIT_SPEED = 28;
  var HOLD_MAX_SPEED = 56;
  var HOLD_ACCEL_MS = 1600;
  var PREVIEW_INTERVAL_MS = 40;
  var COMMIT_DELAY_MS = 280;

  var COPY = {
    'zh-CN': {
      osdOutput: 'OSD 实时写入',
      osdOutputDesc: '保持插件已加载时随时开启或暂停向 RTSS 写入风扇信息，无需重启核心',
      connected: '已连接 RTSS',
      waiting: '等待 RTSS 启动',
      pendingRestart: '需要重启核心使 DLL 生效',
      interval: '刷新间隔',
      intervalDesc: '仅控制写入 RTSS 共享内存的节拍，不影响风扇与温度采样',
      positionMode: '位置模式',
      positionModeDesc: '由 RTSS OverlayEditor 统一排版，或使用绝对坐标固定显示位置',
      anchorMode: 'OverlayEditor 锚点（推荐）',
      customMode: '自定义坐标 (<P=x,y>)',
      customDesc: '点击或长按方向键微调 OSD 坐标，松手后自动保存并实时预览。',
      coordLabel: '当前坐标：X = {x}, Y = {y}',
      detectedLayout: '检测到布局：{layout}',
      noLayout: '未检测到 RTSS OverlayEditor 激活布局，仍可自动附着到当前布局末尾',
      anchorDesc: '在当前 .ovl 布局末尾写入零文本定位锚点，让 OverlayEditor 统一控制位置与样式。',
      anchorReady: '定位锚点已就绪',
      anchorNotConfigured: '尚未配置 FanControl 定位锚点（将先自动创建 .bak 备份）',
      createAnchor: '创建定位锚点',
      reviewAnchor: '更新定位锚点',
      dialogTitle: '修改 RTSS 布局？',
      dialogDesc: '将在修改当前 .ovl 布局文件前自动创建时间戳备份，避免破坏现有监控排版。',
      cancel: '取消',
      proceed: '继续并创建备份',
      successTitle: '已配置 FanControl 定位锚点',
      successDesc: '若当前正打开 OverlayEditor，请重新加载该布局。',
      backupLabel: '备份文件：',
      ok: '确定',
      resetPos: '重置坐标 (0, 0)',
      posControls: 'OSD 坐标方向微调',
      moveUp: '向上移动',
      moveDown: '向下移动',
      moveLeft: '向左移动',
      moveRight: '向右移动',
    },
    'en-US': {
      osdOutput: 'Live OSD output',
      osdOutputDesc: 'Pause or resume RTSS shared memory writes anytime without restarting Core',
      connected: 'RTSS Connected',
      waiting: 'Waiting for RTSS',
      pendingRestart: 'Core restart required for DLL change',
      interval: 'Refresh interval',
      intervalDesc: 'Controls RTSS shared memory update rate only',
      positionMode: 'Position mode',
      positionModeDesc: 'Follow OverlayEditor layout anchor or place at custom coordinates',
      anchorMode: 'OverlayEditor Anchor',
      customMode: 'Custom Coordinates (<P=x,y>)',
      customDesc: 'Click or hold directional keys to nudge OSD coordinates with live preview.',
      coordLabel: 'Current: X = {x}, Y = {y}',
      detectedLayout: 'Detected layout: {layout}',
      noLayout: 'No active OverlayEditor layout found.',
      anchorDesc: 'Appends an invisible FanControl Anchor layer to the end of your .ovl layout.',
      anchorReady: 'FanControl Anchor is ready',
      anchorNotConfigured: 'Anchor not configured yet (.bak backup will be created first)',
      createAnchor: 'Create Anchor',
      reviewAnchor: 'Update Anchor',
      dialogTitle: 'Modify RTSS layout?',
      dialogDesc: 'A timestamped backup of your .ovl file will be saved before making changes.',
      cancel: 'Cancel',
      proceed: 'Create Backup & Apply',
      successTitle: 'FanControl Anchor configured',
      successDesc: 'Reload the layout inside OverlayEditor if it is currently open.',
      backupLabel: 'Backup path:',
      ok: 'OK',
      resetPos: 'Reset (0, 0)',
      posControls: 'OSD position controls',
      moveUp: 'Move up',
      moveDown: 'Move down',
      moveLeft: 'Move left',
      moveRight: 'Move right',
    },
    'ja-JP': {
      osdOutput: 'リアルタイム OSD 出力',
      osdOutputDesc: 'コアを再起動せずに RTSS 共有メモリへのファン書き込みを随時切り替えできます',
      connected: 'RTSS 接続済み',
      waiting: 'RTSS 起動待ち',
      pendingRestart: 'DLL 反映にはコア再起動が必要です',
      interval: '更新間隔',
      intervalDesc: 'RTSS 共有メモリへの書き込み間隔のみ制御し、センサーサンプリングに影響しません',
      positionMode: '位置モード',
      positionModeDesc: 'OverlayEditor レイアウトまたは絶対座標 (<P=x,y>) で位置を制御します',
      anchorMode: 'OverlayEditor アンカー（推奨）',
      customMode: 'カスタム座標 (<P=x,y>)',
      customDesc: '方向ボタンをクリックまたは長押し・矢印キーで微調整し、自動で保存・反映します。',
      coordLabel: '現在座標：X = {x}, Y = {y}',
      detectedLayout: '検出レイアウト：{layout}',
      noLayout: '有効な OverlayEditor レイアウトが見つかりませんでした',
      anchorDesc: '現在の .ovl レイアウト末尾に空の定位アンカーを追加し、OverlayEditor 側で表示位置を一括管理します。',
      anchorReady: '定位アンカーは準備完了です',
      anchorNotConfigured: '定位アンカー未設定（先に .bak バックアップを作成します）',
      createAnchor: '定位アンカーを作成',
      reviewAnchor: '定位アンカーを更新',
      dialogTitle: 'RTSS レイアウトを変更しますか？',
      dialogDesc: '変更前に現在の .ovl ファイルのタイムスタンプ付きバックアップを自動作成します。',
      cancel: 'キャンセル',
      proceed: 'バックアップして続行',
      successTitle: 'FanControl 定位アンカーを設定しました',
      successDesc: 'OverlayEditor を開いている場合はレイアウトを再読み込みしてください。',
      backupLabel: 'バックアップ先：',
      ok: '完了',
      resetPos: '座標をリセット (0, 0)',
      posControls: 'OSD 位置コントロール',
      moveUp: '上へ移動',
      moveDown: '下へ移動',
      moveLeft: '左へ移動',
      moveRight: '右へ移動',
    },
  };

  function getText(locale) {
    var low = String(locale || '').toLowerCase();
    if (low.indexOf('zh') === 0) return COPY['zh-CN'];
    if (low.indexOf('ja') === 0) return COPY['ja-JP'];
    return COPY['en-US'];
  }

  function clampPos(v) {
    return Math.max(RTSS_POS_MIN, Math.min(RTSS_POS_MAX, Math.round(Number(v) || 0)));
  }

  function normalizeSettings(raw) {
    var src = raw || {};
    var interval = String(src.updateIntervalMs || '1000');
    if (['250', '500', '1000', '2000'].indexOf(interval) < 0) interval = '1000';
    return {
      osdActive: src.osdActive !== false,
      updateIntervalMs: interval,
      positionMode: src.positionMode === 'custom' ? 'custom' : 'anchor',
      positionX: clampPos(src.positionX),
      positionY: clampPos(src.positionY),
    };
  }

  function RTSSSettingsPanel(props) {
    var plugin = props.plugin;
    var host = props.host;
    var ui = host.ui;
    var icons = host.icons;

    var liveReady = Boolean(plugin.running && !plugin.pendingRestart);

    var localeState = React.useState(host.locale.current());
    var locale = localeState[0];
    var setLocale = localeState[1];
    React.useEffect(function () {
      return host.locale.subscribe(setLocale);
    }, [host]);
    var t = getText(locale);

    var settingsState = React.useState(function () {
      return normalizeSettings(null);
    });
    var settings = settingsState[0];
    var setSettings = settingsState[1];

    var statusState = React.useState(null);
    var rtssStatus = statusState[0];
    var setRtssStatus = statusState[1];

    var layoutState = React.useState(null);
    var layoutStatus = layoutState[0];
    var setLayoutStatus = layoutState[1];

    var busyState = React.useState(false);
    var saving = busyState[0];
    var setSaving = busyState[1];

    var confirmOpenState = React.useState(false);
    var confirmOpen = confirmOpenState[0];
    var setConfirmOpen = confirmOpenState[1];

    var anchorResultState = React.useState(null);
    var anchorResult = anchorResultState[0];
    var setAnchorResult = anchorResultState[1];

    var draftPosRef = React.useRef({ x: 0, y: 0 });
    var settingsRef = React.useRef(settings);
    settingsRef.current = settings;

    var previewLastRef = React.useRef(0);
    var commitTimerRef = React.useRef(null);
    var holdFrameRef = React.useRef(null);
    var holdDelayRef = React.useRef(null);

    React.useEffect(function () {
      var active = true;
      void host.getSettings().then(function (raw) {
        if (!active) return;
        var norm = normalizeSettings(raw);
        draftPosRef.current = { x: norm.positionX, y: norm.positionY };
        setSettings(norm);
      }).catch(function () {});

      if (liveReady) {
        void host.invoke('get-status').then(function (res) {
          if (active && res && res.ok) setRtssStatus(res);
        }).catch(function () {});
        void host.invoke('get-layout-status').then(function (res) {
          if (active && res) setLayoutStatus(res);
        }).catch(function () {});
      }
      return function () { active = false; };
    }, [host, liveReady]);

    function persistSettings(next) {
      setSaving(true);
      return host.saveSettings(next).then(function () {
        if (liveReady) {
          return host.invoke('get-status').then(function (st) {
            if (st && st.ok) setRtssStatus(st);
          }).catch(function () {});
        }
      }).catch(function (err) {
        host.toast.error(err && err.message ? err.message : String(err));
      }).finally(function () {
        setSaving(false);
      });
    }

    function stopHold() {
      if (holdDelayRef.current !== null) {
        window.clearTimeout(holdDelayRef.current);
        holdDelayRef.current = null;
      }
      if (holdFrameRef.current !== null) {
        window.cancelAnimationFrame(holdFrameRef.current);
        holdFrameRef.current = null;
      }
    }

    React.useEffect(function () {
      return function () {
        stopHold();
        if (commitTimerRef.current !== null) window.clearTimeout(commitTimerRef.current);
      };
    }, []);

    function sendPreview(pos) {
      if (!liveReady) return;
      var now = performance.now();
      if (now - previewLastRef.current < PREVIEW_INTERVAL_MS) return;
      previewLastRef.current = now;
      void host.invoke('preview-position', {
        mode: 'custom',
        x: pos.x,
        y: pos.y,
      }).catch(function () {});
    }

    function applyPos(nextPos, immediateCommit) {
      var clamped = { x: clampPos(nextPos.x), y: clampPos(nextPos.y) };
      draftPosRef.current = clamped;
      var nextSettings = Object.assign({}, settingsRef.current, {
        positionMode: 'custom',
        positionX: clamped.x,
        positionY: clamped.y,
      });
      setSettings(nextSettings);
      sendPreview(clamped);
      if (commitTimerRef.current !== null) window.clearTimeout(commitTimerRef.current);
      commitTimerRef.current = window.setTimeout(function () {
        void host.invoke('preview-position', {
          mode: 'custom',
          x: draftPosRef.current.x,
          y: draftPosRef.current.y,
        }).catch(function () {});
        void persistSettings(Object.assign({}, settingsRef.current, {
          positionMode: 'custom',
          positionX: draftPosRef.current.x,
          positionY: draftPosRef.current.y,
        }));
      }, immediateCommit ? 0 : COMMIT_DELAY_MS);
    }

    function startHold(axis, dir) {
      stopHold();
      applyPos({
        x: draftPosRef.current.x + (axis === 'x' ? dir * CLICK_STEP : 0),
        y: draftPosRef.current.y + (axis === 'y' ? dir * CLICK_STEP : 0),
      }, false);

      holdDelayRef.current = window.setTimeout(function () {
        var startedAt = performance.now();
        var lastTs = startedAt;
        var carry = 0;
        function tick(now) {
          var elapsed = now - startedAt;
          var dt = Math.min(64, now - lastTs) / 1000;
          lastTs = now;
          var ratio = Math.min(1, elapsed / HOLD_ACCEL_MS);
          var speed = HOLD_INIT_SPEED + (HOLD_MAX_SPEED - HOLD_INIT_SPEED) * ratio;
          carry += speed * dt;
          var steps = Math.floor(carry);
          if (steps > 0) {
            carry -= steps;
            applyPos({
              x: draftPosRef.current.x + (axis === 'x' ? dir * steps : 0),
              y: draftPosRef.current.y + (axis === 'y' ? dir * steps : 0),
            }, false);
          }
          holdFrameRef.current = window.requestAnimationFrame(tick);
        }
        holdFrameRef.current = window.requestAnimationFrame(tick);
      }, HOLD_DELAY_MS);
    }

    function refreshLayout() {
      if (!liveReady) return;
      void host.invoke('get-layout-status').then(function (st) {
        if (st) setLayoutStatus(st);
      }).catch(function (err) {
        host.toast.error(err && err.message ? err.message : String(err));
      });
    }

    function handleCreateAnchor() {
      if (!liveReady) return;
      setSaving(true);
      void host.invoke('create-anchor').then(function (st) {
        if (st && st.ok === false) {
          throw new Error(st.error || 'Failed to create anchor');
        }
        setLayoutStatus(st);
        setConfirmOpen(false);
        setAnchorResult(st);
      }).catch(function (err) {
        host.toast.error(err && err.message ? err.message : String(err));
      }).finally(function () {
        setSaving(false);
      });
    }

    var StatusBadge = !liveReady
      ? h(ui.Badge, { variant: 'warning' }, t.pendingRestart)
      : h(ui.Badge, { variant: rtssStatus && rtssStatus.rtssConnected ? 'success' : 'default' },
          rtssStatus && rtssStatus.rtssConnected ? t.connected : t.waiting);

    return h('div', {
      style: {
        marginTop: '12px',
        borderRadius: '14px',
        border: '1px solid var(--border)',
        background: 'color-mix(in srgb, var(--background) 65%, transparent)',
        overflow: 'hidden',
      },
    },
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '14px 16px',
          flexWrap: 'wrap',
        },
      },
        h('div', { style: { flex: '1 1 220px', minWidth: '200px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
            h('span', { style: { fontSize: '14px', fontWeight: 500, color: 'var(--foreground)' } }, t.osdOutput),
            StatusBadge
          ),
          h('div', { style: { marginTop: '3px', fontSize: '12px', lineHeight: 1.5, color: 'var(--muted-foreground)' } }, t.osdOutputDesc)
        ),
        h('div', { style: { flexShrink: 0 } },
          h(ui.ToggleSwitch, {
            enabled: settings.osdActive,
            disabled: saving,
            size: 'sm',
            color: 'green',
            onChange: function (checked) {
              var next = Object.assign({}, settings, { osdActive: checked });
              setSettings(next);
              void persistSettings(next);
            }
          })
        )
      ),

      h('div', {
        style: {
          borderTop: '1px solid color-mix(in srgb, var(--border) 65%, transparent)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '14px 16px',
          flexWrap: 'wrap',
        },
      },
        h('div', { style: { flex: '1 1 220px', minWidth: '200px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 500, color: 'var(--foreground)' } },
            h(icons.rotateCw, { className: 'h-3.5 w-3.5 text-muted-foreground' }),
            h('span', null, t.interval)
          ),
          h('div', { style: { marginTop: '3px', fontSize: '12px', lineHeight: 1.5, color: 'var(--muted-foreground)' } }, t.intervalDesc)
        ),
        h('div', { style: { width: '148px', flexShrink: 0 } },
          h(ui.Select, {
            value: settings.updateIntervalMs,
            disabled: !settings.osdActive || saving,
            size: 'sm',
            options: [
              { value: '250', label: '250 ms' },
              { value: '500', label: '500 ms' },
              { value: '1000', label: '1 s' },
              { value: '2000', label: '2 s' }
            ],
            onChange: function (val) {
              var next = Object.assign({}, settings, { updateIntervalMs: String(val) });
              setSettings(next);
              void persistSettings(next);
            }
          })
        )
      ),

      h('div', { style: { borderTop: '1px solid color-mix(in srgb, var(--border) 65%, transparent)' } },
        h('div', {
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            padding: '14px 16px',
            flexWrap: 'wrap',
          },
        },
          h('div', { style: { flex: '1 1 220px', minWidth: '200px' } },
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: 500, color: 'var(--foreground)' } },
              h(icons.mapPin, { className: 'h-3.5 w-3.5 text-muted-foreground' }),
              h('span', null, t.positionMode)
            ),
            h('div', { style: { marginTop: '3px', fontSize: '12px', lineHeight: 1.5, color: 'var(--muted-foreground)' } }, t.positionModeDesc)
          ),
          h('div', { style: { width: '236px', flexShrink: 0 } },
            h(ui.Select, {
              value: settings.positionMode,
              disabled: saving,
              size: 'sm',
              options: [
                { value: 'anchor', label: t.anchorMode },
                { value: 'custom', label: t.customMode }
              ],
              onChange: function (val) {
                var nextMode = val === 'custom' ? 'custom' : 'anchor';
                var next = Object.assign({}, settings, { positionMode: nextMode });
                setSettings(next);
                void persistSettings(next);
                if (nextMode === 'anchor') refreshLayout();
              }
            })
          )
        ),

        settings.positionMode === 'custom' && h('div', {
          style: {
            margin: '0 16px 14px 16px',
            padding: '12px 14px',
            borderRadius: '10px',
            border: '1px solid color-mix(in srgb, var(--border) 70%, transparent)',
            background: 'color-mix(in srgb, var(--muted) 35%, transparent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '16px',
          },
        },
          h('div', {
            role: 'group',
            tabIndex: 0,
            'aria-label': t.posControls,
            style: {
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 36px)',
              gridTemplateRows: 'repeat(3, 36px)',
              gap: '4px',
              flexShrink: 0,
              alignItems: 'center',
              justifyItems: 'center',
              borderRadius: '8px',
              outline: 'none',
            },
            onKeyDown: function (e) {
              if (!liveReady) return;
              var step = e.shiftKey ? 10 : CLICK_STEP;
              if (e.key === 'ArrowUp') { e.preventDefault(); applyPos({ x: draftPosRef.current.x, y: draftPosRef.current.y - step }, false); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); applyPos({ x: draftPosRef.current.x, y: draftPosRef.current.y + step }, false); }
              else if (e.key === 'ArrowLeft') { e.preventDefault(); applyPos({ x: draftPosRef.current.x - step, y: draftPosRef.current.y }, false); }
              else if (e.key === 'ArrowRight') { e.preventDefault(); applyPos({ x: draftPosRef.current.x + step, y: draftPosRef.current.y }, false); }
            }
          },
            h('span'),
            h(ui.Button, {
              variant: 'ghost', size: 'sm', className: 'h-9 w-9 p-0',
              icon: h(icons.arrowUp, { className: 'h-4 w-4' }),
              'aria-label': t.moveUp,
              disabled: !liveReady || settings.positionY <= RTSS_POS_MIN,
              onPointerDown: function () { startHold('y', -1); },
              onPointerUp: stopHold, onPointerCancel: stopHold
            }),
            h('span'),
            h(ui.Button, {
              variant: 'ghost', size: 'sm', className: 'h-9 w-9 p-0',
              icon: h(icons.arrowLeft, { className: 'h-4 w-4' }),
              'aria-label': t.moveLeft,
              disabled: !liveReady || settings.positionX <= RTSS_POS_MIN,
              onPointerDown: function () { startHold('x', -1); },
              onPointerUp: stopHold, onPointerCancel: stopHold
            }),
            h(ui.Button, {
              variant: 'outline', size: 'sm', className: 'h-9 w-9 p-0',
              icon: h(icons.rotateCcw, { className: 'h-3.5 w-3.5' }),
              title: t.resetPos,
              'aria-label': t.resetPos,
              disabled: !liveReady || (settings.positionX === 0 && settings.positionY === 0),
              onClick: function () { applyPos({ x: 0, y: 0 }, true); }
            }),
            h(ui.Button, {
              variant: 'ghost', size: 'sm', className: 'h-9 w-9 p-0',
              icon: h(icons.arrowRight, { className: 'h-4 w-4' }),
              'aria-label': t.moveRight,
              disabled: !liveReady || settings.positionX >= RTSS_POS_MAX,
              onPointerDown: function () { startHold('x', 1); },
              onPointerUp: stopHold, onPointerCancel: stopHold
            }),
            h('span'),
            h(ui.Button, {
              variant: 'ghost', size: 'sm', className: 'h-9 w-9 p-0',
              icon: h(icons.arrowDown, { className: 'h-4 w-4' }),
              'aria-label': t.moveDown,
              disabled: !liveReady || settings.positionY >= RTSS_POS_MAX,
              onPointerDown: function () { startHold('y', 1); },
              onPointerUp: stopHold, onPointerCancel: stopHold
            }),
            h('span')
          ),
          h('div', { style: { flex: '1 1 200px', minWidth: '180px', fontSize: '12px', color: 'var(--muted-foreground)' } },
            h('p', { style: { lineHeight: 1.6, margin: 0 } }, t.customDesc),
            h('div', { style: { marginTop: '6px', fontVariantNumeric: 'tabular-nums', fontWeight: 500, color: 'var(--foreground)' } },
              t.coordLabel.replace('{x}', String(settings.positionX)).replace('{y}', String(settings.positionY))
            )
          )
        ),

        settings.positionMode === 'anchor' && liveReady && h('div', {
          style: {
            margin: '0 16px 14px 16px',
            padding: '12px 14px',
            borderRadius: '10px',
            border: '1px solid color-mix(in srgb, var(--border) 70%, transparent)',
            background: 'color-mix(in srgb, var(--muted) 35%, transparent)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            fontSize: '12px',
            color: 'var(--muted-foreground)',
          },
        },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' } },
            h('span', { style: { color: 'var(--foreground)', fontWeight: 500 } }, layoutStatus && layoutStatus.layoutName
              ? t.detectedLayout.replace('{layout}', layoutStatus.layoutName)
              : t.noLayout),
            h(ui.Button, {
              variant: 'ghost', size: 'sm',
              icon: h(icons.refreshCw, { className: 'h-3.5 w-3.5' }),
              onClick: refreshLayout
            })
          ),
          h('p', { style: { lineHeight: 1.5, margin: 0 } }, t.anchorDesc),
          layoutStatus && layoutStatus.anchorState === 'confirmed'
            ? h('span', { style: { color: '#10b981', fontWeight: 500 } }, t.anchorReady)
            : layoutStatus && layoutStatus.installed && layoutStatus.layoutPath
              ? h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' } },
                  h('span', null, t.anchorNotConfigured),
                  h(ui.Button, {
                    variant: 'outline', size: 'sm', loading: saving,
                    onClick: function () { setConfirmOpen(true); }
                  }, layoutStatus.anchorState === 'missing' ? t.createAnchor : t.reviewAnchor)
                )
              : null
        )
      ),

      h(ui.Dialog, { open: confirmOpen, onOpenChange: setConfirmOpen },
        h(ui.DialogContent, null,
          h(ui.DialogHeader, null,
            h(ui.DialogTitle, null, t.dialogTitle),
            h(ui.DialogDescription, null, t.dialogDesc)
          ),
          layoutStatus && layoutStatus.layoutName && h('div', {
            className: 'rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground'
          }, layoutStatus.layoutName),
          h(ui.DialogFooter, null,
            h(ui.Button, { variant: 'ghost', size: 'sm', onClick: function () { setConfirmOpen(false); } }, t.cancel),
            h(ui.Button, { variant: 'primary', size: 'sm', loading: saving, onClick: handleCreateAnchor }, t.proceed)
          )
        )
      ),

      h(ui.Dialog, { open: anchorResult !== null, onOpenChange: function (open) { if (!open) setAnchorResult(null); } },
        h(ui.DialogContent, null,
          h(ui.DialogHeader, null,
            h(ui.DialogTitle, null, t.successTitle),
            h(ui.DialogDescription, null, t.successDesc)
          ),
          anchorResult && anchorResult.backupPath && h('div', {
            className: 'space-y-1 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-muted-foreground'
          },
            h('div', { className: 'font-medium text-foreground' }, t.backupLabel),
            h('div', { className: 'break-all font-mono text-[11px]' }, anchorResult.backupPath)
          ),
          h(ui.DialogFooter, null,
            h(ui.Button, { variant: 'primary', size: 'sm', onClick: function () { setAnchorResult(null); } }, t.ok)
          )
        )
      )
    );
  }

  runtime.registerSettingsPanel({
    id: 'rtss-osd',
    component: RTSSSettingsPanel,
  });
})();
