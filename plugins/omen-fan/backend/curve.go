package main

import (
	"math"
	"sort"
	"time"
)

const (
	emergencyHighTempC = 92.0
	minCurveTempC      = 30.0
	maxCurveTempC      = 100.0
)

type CurvePoint struct {
	Temperature float64 `json:"temperature"`
	RPM         float64 `json:"rpm"`
}

type FanCurve struct {
	Points                    []CurvePoint `json:"points"`
	ResponseTime              float64      `json:"responseTime"`
	LoweringDelay             float64      `json:"loweringDelay"`
	HighTemperatureProtection bool         `json:"highTemperatureProtection"`
}

type DualFanCurves struct {
	CPU FanCurve `json:"cpu"`
	GPU FanCurve `json:"gpu"`
}

func DefaultCurvePreset(preset string, minRPM, maxRPM int) FanCurve {
	if minRPM <= 0 {
		minRPM = 1200
	}
	if maxRPM <= minRPM {
		maxRPM = 5800
	}
	span := float64(maxRPM - minRPM)
	clampR := func(pct float64) float64 {
		raw := float64(minRPM) + span*pct
		return math.Round(raw/100.0) * 100.0
	}

	switch preset {
	case "quiet":
		return FanCurve{
			Points: []CurvePoint{
				{Temperature: 40, RPM: float64(minRPM)},
				{Temperature: 55, RPM: clampR(0.18)},
				{Temperature: 70, RPM: clampR(0.38)},
				{Temperature: 82, RPM: clampR(0.66)},
				{Temperature: 92, RPM: float64(maxRPM)},
			},
			ResponseTime:              3,
			LoweringDelay:             8,
			HighTemperatureProtection: true,
		}
	case "aggressive":
		return FanCurve{
			Points: []CurvePoint{
				{Temperature: 40, RPM: clampR(0.25)},
				{Temperature: 55, RPM: clampR(0.45)},
				{Temperature: 68, RPM: clampR(0.70)},
				{Temperature: 78, RPM: clampR(0.90)},
				{Temperature: 88, RPM: float64(maxRPM)},
			},
			ResponseTime:              1,
			LoweringDelay:             3,
			HighTemperatureProtection: true,
		}
	default: // balanced
		return FanCurve{
			Points: []CurvePoint{
				{Temperature: 40, RPM: float64(minRPM)},
				{Temperature: 55, RPM: clampR(0.30)},
				{Temperature: 68, RPM: clampR(0.55)},
				{Temperature: 80, RPM: clampR(0.80)},
				{Temperature: 90, RPM: float64(maxRPM)},
			},
			ResponseTime:              2,
			LoweringDelay:             5,
			HighTemperatureProtection: true,
		}
	}
}

func NormalizeCurve(curve FanCurve, minRPM, maxRPM int) FanCurve {
	if minRPM <= 0 {
		minRPM = 1200
	}
	if maxRPM <= minRPM {
		maxRPM = 6000
	}
	out := FanCurve{
		ResponseTime:              clampFloat(curve.ResponseTime, 0, 60),
		LoweringDelay:             clampFloat(curve.LoweringDelay, 0, 300),
		HighTemperatureProtection: curve.HighTemperatureProtection,
	}
	pts := make([]CurvePoint, 0, len(curve.Points))
	for _, pt := range curve.Points {
		temp := clampFloat(math.Round(pt.Temperature), minCurveTempC, maxCurveTempC)
		rpm := clampFloat(math.Round(pt.RPM/100.0)*100.0, float64(minRPM), float64(maxRPM))
		pts = append(pts, CurvePoint{Temperature: temp, RPM: rpm})
	}
	if len(pts) < 2 {
		return DefaultCurvePreset("balanced", minRPM, maxRPM)
	}
	sort.Slice(pts, func(i, j int) bool {
		return pts[i].Temperature < pts[j].Temperature
	})
	dedup := make([]CurvePoint, 0, len(pts))
	for _, pt := range pts {
		if len(dedup) > 0 && dedup[len(dedup)-1].Temperature == pt.Temperature {
			dedup[len(dedup)-1].RPM = pt.RPM
			continue
		}
		dedup = append(dedup, pt)
	}
	for i := 1; i < len(dedup); i++ {
		if dedup[i].RPM < dedup[i-1].RPM {
			dedup[i].RPM = dedup[i-1].RPM
		}
	}
	out.Points = dedup
	return out
}

func EvaluateCurveRPM(curve FanCurve, tempC float64, minRPM, maxRPM int) int {
	norm := NormalizeCurve(curve, minRPM, maxRPM)
	if norm.HighTemperatureProtection && tempC >= emergencyHighTempC {
		return maxRPM
	}
	pts := norm.Points
	if tempC <= pts[0].Temperature {
		return int(math.Round(pts[0].RPM))
	}
	last := pts[len(pts)-1]
	if tempC >= last.Temperature {
		return int(math.Round(last.RPM))
	}
	for i := 1; i < len(pts); i++ {
		left := pts[i-1]
		right := pts[i]
		if tempC <= right.Temperature {
			spanT := right.Temperature - left.Temperature
			if spanT <= 0 {
				return int(math.Round(right.RPM))
			}
			ratio := (tempC - left.Temperature) / spanT
			rpm := left.RPM + ratio*(right.RPM-left.RPM)
			return int(math.Round(rpm))
		}
	}
	return int(math.Round(last.RPM))
}

type CurveSmoothingState struct {
	HasCurrent     bool
	CurrentRPM     int
	CooldownTarget int
	CooldownSince  time.Time
	LastStepAt     time.Time
}

// StepCurveTarget applies asymmetric ramp-up responseTime and ramp-down loweringDelay hysteresis.
func StepCurveTarget(state *CurveSmoothingState, curve FanCurve, tempC float64, minRPM, maxRPM int, now time.Time) int {
	desired := EvaluateCurveRPM(curve, tempC, minRPM, maxRPM)
	if curve.HighTemperatureProtection && tempC >= emergencyHighTempC {
		state.HasCurrent = true
		state.CurrentRPM = maxRPM
		state.CooldownTarget = 0
		state.LastStepAt = now
		return maxRPM
	}
	if !state.HasCurrent {
		state.HasCurrent = true
		state.CurrentRPM = desired
		state.LastStepAt = now
		return desired
	}

	dt := now.Sub(state.LastStepAt).Seconds()
	if dt < 0 {
		dt = 0
	}
	state.LastStepAt = now

	if desired >= state.CurrentRPM {
		state.CooldownTarget = 0
		if curve.ResponseTime <= 0.1 || desired-state.CurrentRPM <= 100 {
			state.CurrentRPM = desired
			return desired
		}
		maxStep := int(math.Round(float64(maxRPM-minRPM) * math.Min(1.0, dt/curve.ResponseTime)))
		if maxStep < 100 {
			maxStep = 100
		}
		next := state.CurrentRPM + maxStep
		if next > desired {
			next = desired
		}
		state.CurrentRPM = next
		return next
	}

	// Lowering target RPM: wait for loweringDelay before reducing speed.
	if curve.LoweringDelay > 0 {
		if state.CooldownTarget == 0 || math.Abs(float64(desired-state.CooldownTarget)) > 250 {
			state.CooldownTarget = desired
			state.CooldownSince = now
			return state.CurrentRPM
		}
		if now.Sub(state.CooldownSince).Seconds() < curve.LoweringDelay {
			return state.CurrentRPM
		}
	}

	step := 150
	next := state.CurrentRPM - step
	if next < desired {
		next = desired
	}
	state.CurrentRPM = next
	if next == desired {
		state.CooldownTarget = 0
	}
	return next
}

func clampFloat(v, minVal, maxVal float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return minVal
	}
	if v < minVal {
		return minVal
	}
	if v > maxVal {
		return maxVal
	}
	return v
}
