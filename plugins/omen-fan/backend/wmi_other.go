//go:build !windows

package main

func ProbeHardware() WMIProbeResult {
	return WMIProbeResult{
		Supported: false,
		Category:  "non-windows",
		Reason:    "当前系统不是 Windows，使用模拟模式运行",
	}
}

func InvokeBIOSCommand(commandType uint32, payload []byte) WMICommandResult {
	return WMICommandResult{
		OK:       false,
		Category: "non-windows",
		Message:  "non-windows",
	}
}

func InvokeBIOSCommandEx(command, commandType uint32, payload []byte) WMICommandResult {
	return InvokeBIOSCommand(commandType, payload)
}

func DetectOGHEnvironment() OGHSnapshot {
	return OGHSnapshot{}
}
