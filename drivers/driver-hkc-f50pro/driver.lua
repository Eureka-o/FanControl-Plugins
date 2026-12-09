-- HKC F50 Pro HID driver for FanControl (Host API v1)
-- Hardware spec:
--   VID=0x4348 PID=0xF500 UsagePage=0xFF00 Usage=0x0001 (bootloader PID=0xF501 excluded)
--   Report OUT 0x01 (64B): [0x01, pwmLo, pwmHi, 0x5A, flags, powerEvent, sum1, 0xA5, delayGear, sum2, ...]
--   Report IN  0x02 (64B): [0x02, rpmLo, rpmHi, blMinor, blMajor, appMinor, appMajor, ...]
--   PWM control range: 0 (stop), 200..1000 (20.0%..100.0%, 0.1% ticks)

local M = {}

local REPORT_OUT_ID = 0x01
local REPORT_IN_ID = 0x02
local REPORT_LEN = 64
local MIN_ACTIVE_PWM = 200
local MAX_PWM = 1000

local handle = nil
local input_report_len = REPORT_LEN
local smart_start_stop = true
local delay_off_sec = "10"
local last_pwm = 0
local has_target = false

local function clamp_pwm(value, unit)
  local n = tonumber(value) or 0
  if unit == "percent" then
    n = math.floor(n * 10 + 0.5)
  else
    n = math.floor(n + 0.5)
  end
  if n <= 0 then
    return 0
  end
  if n < MIN_ACTIVE_PWM then
    return MIN_ACTIVE_PWM
  end
  if n > MAX_PWM then
    return MAX_PWM
  end
  return n
end

local function resolve_delay_gear(sec_str)
  local s = tostring(sec_str or "")
  if s == "10" then
    return true, 0
  elseif s == "30" then
    return true, 1
  elseif s == "60" then
    return true, 2
  end
  return false, 0
end

local function normal_flags()
  if smart_start_stop then
    return 0x01
  end
  return 0x00
end

local function apply_local_settings(settings)
  if type(settings) ~= "table" then
    return
  end
  if type(settings.smartStartStop) == "boolean" then
    smart_start_stop = settings.smartStartStop
  end
  if settings.delayOffSec ~= nil then
    delay_off_sec = tostring(settings.delayOffSec)
  end
end

local function build_control_frame(pwm, flags, power_event, delay_gear)
  local frame = host.bytes.zeros(REPORT_LEN)
  local lo, hi = host.bytes.split_u16le(pwm)
  frame[1] = REPORT_OUT_ID
  frame[2] = lo
  frame[3] = hi
  frame[4] = 0x5A
  frame[5] = host.bytes.band(flags or 0, 0xFF)
  frame[6] = host.bytes.band(power_event or 0, 0xFF)
  frame[7] = host.bytes.sum8(frame, 2, 6)
  frame[8] = 0xA5
  frame[9] = host.bytes.band(delay_gear or 0, 0xFF)
  frame[10] = host.bytes.sum8(frame, 2, 9)
  return frame
end

local function write_control_frame(frame, timeout_ms)
  -- HKC can ignore an interrupt write even when Windows reports success.
  local write = host.hid.set_output_report or host.hid.write_with_fallback
  local ok, err = write(handle, frame, timeout_ms)
  if not ok then
    local message = "HKC F50 Pro HID output write failed: " .. tostring(err)
    host.log("warn", message)
    return false, message
  end
  return true, nil
end

local function parse_telemetry(rep)
  if type(rep) ~= "table" or #rep < 7 or rep[1] ~= REPORT_IN_ID then
    return nil, "HKC F50 Pro invalid input report header"
  end
  local rpm = host.bytes.u16le(rep[2], rep[3])
  local fw = string.format("BL %d.%d / APP %d.%d", rep[5], rep[4], rep[7], rep[6])
  return {
    currentRpm = rpm,
    physicalRpmValid = true,
    controlUnit = "percent_1000",
    firmwareVersion = fw,
    hostControlled = true,
  }, nil
end

local function read_telemetry()
  if not handle then
    return nil, "HKC F50 Pro device is not connected"
  end
  local rep, err = host.hid.get_input_report(handle, REPORT_IN_ID, input_report_len, 500)
  if not rep then
    return nil, err or "get_input_report failed"
  end
  return parse_telemetry(rep)
end

function M.connect(endpoint, settings)
  local addr = endpoint and endpoint.address or ""
  if addr == "" then
    return nil, "HKC F50 Pro endpoint path is empty"
  end
  if handle then
    host.hid.close(handle)
    handle = nil
  end
  local h, err = host.hid.open(addr)
  if not h then
    return nil, "open HKC F50 Pro HID failed: " .. tostring(err)
  end
  handle = h
  input_report_len = REPORT_LEN
  has_target = false
  apply_local_settings(settings)

  local info = host.hid.info(handle)
  if info and info.inputReportLen and info.inputReportLen > 0 then
    input_report_len = info.inputReportLen
  end

  local initial, read_err = read_telemetry()
  if not initial and read_err then
    host.log("warn", "HKC F50 Pro initial GetInputReport failed: " .. tostring(read_err))
  end

  return {
    displayName = "HKC F50 Pro",
    firmwareVersion = initial and initial.firmwareVersion or "",
    controlUnit = "percent_1000",
    telemetryUnit = "rpm",
    hostControlsSpeed = true,
    supportsZeroTarget = true,
    minActiveTarget = MIN_ACTIVE_PWM,
    maxTarget = MAX_PWM,
    initialTelemetry = initial,
  }, nil
end

function M.disconnect()
  has_target = false
  if handle then
    local h = handle
    handle = nil
    local ok, err = host.hid.close(h)
    if not ok then
      return false, err
    end
  end
  return true, nil
end

function M.set_target(value, unit)
  if not handle then
    return false, "HKC F50 Pro device is not connected"
  end
  local pwm = clamp_pwm(value, unit)
  local frame = build_control_frame(pwm, normal_flags(), 0, 0)
  local ok, err = write_control_frame(frame, 700)
  if ok then
    last_pwm = pwm
    has_target = true
  end
  return ok, err
end

function M.keepalive(current_target, unit)
  return M.set_target(current_target, unit)
end

function M.poll_telemetry()
  return read_telemetry()
end

function M.apply_settings(settings)
  apply_local_settings(settings)
  if not handle or not has_target then
    return true, nil
  end
  local frame = build_control_frame(last_pwm, normal_flags(), 0, 0)
  return write_control_frame(frame, 700)
end

function M.on_power_event(event)
  if not handle then
    return true, nil
  end
  if event == "suspend" then
    -- Verified on hardware: event=2 requires flags bit0=1 to trigger sleep stop.
    if not smart_start_stop then
      return true, nil
    end
    local frame = build_control_frame(last_pwm, 0x01, 2, 0)
    return write_control_frame(frame, 250)
  elseif event == "shutdown" then
    -- Verified on hardware: bit1=1 (delay off) operates independently of bit0=1 (smart stop).
    local delay_enabled, delay_gear = resolve_delay_gear(delay_off_sec)
    local flags = 0
    if smart_start_stop then
      flags = host.bytes.bor(flags, 0x01)
    end
    if delay_enabled then
      flags = host.bytes.bor(flags, 0x02)
    end
    if flags == 0 then
      return true, nil
    end
    local frame = build_control_frame(last_pwm, flags, 1, delay_gear)
    return write_control_frame(frame, 250)
  elseif event == "resume" then
    if not has_target then
      return true, nil
    end
    local frame = build_control_frame(last_pwm, normal_flags(), 3, 0)
    return write_control_frame(frame, 500)
  end
  -- logoff / app_exit: do not force shutdown countdown; firmware respects last bit0 flag.
  return true, nil
end

function M.health_check()
  local frame, err = read_telemetry()
  if not frame then
    return false, err
  end
  return true, nil
end

return M
