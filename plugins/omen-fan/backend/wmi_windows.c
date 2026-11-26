#define COBJMACROS
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0601
#endif

#include "wmi_windows.h"
#include <windows.h>
#include <winsvc.h>
#include <tlhelp32.h>
#include <objbase.h>
#include <oleauto.h>
#include <wbemidl.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

#define OMEN_BIOS_COMMAND 0x20008u
#define OMEN_CMD_SYSTEM_DESIGN 0x28u
#define OMEN_CMD_FAN_STATE 0x10u
#define OMEN_CMD_FAN_TYPE 0x2Cu
#define OMEN_CMD_CURRENT_LEVELS 0x2Du
#define OMEN_CMD_FAN_TABLE 0x2Fu

static const uint8_t OMEN_SIGN[4] = { 0x53, 0x45, 0x43, 0x55 }; /* "SECU" */

static void set_str(char* dst, size_t cap, const char* src) {
    if (!dst || cap == 0) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t len = strlen(src);
    if (len >= cap) len = cap - 1;
    memcpy(dst, src, len);
    dst[len] = '\0';
}

static void append_csv(char* dst, size_t cap, const char* token) {
    if (!dst || cap == 0 || !token || token[0] == '\0') return;
    size_t cur_len = strlen(dst);
    size_t tok_len = strlen(token);
    if (cur_len > 0) {
        if (cur_len + 1 + tok_len >= cap) return;
        dst[cur_len] = ',';
        memcpy(dst + cur_len + 1, token, tok_len);
        dst[cur_len + 1 + tok_len] = '\0';
    } else {
        if (tok_len >= cap) tok_len = cap - 1;
        memcpy(dst, token, tok_len);
        dst[tok_len] = '\0';
    }
}

static void fail_probe(omen_wmi_probe_result_t* out, const char* category, const char* message, HRESULT hr) {
    out->ok = 0;
    set_str(out->category, sizeof(out->category), category);
    if (hr != S_OK) {
        _snprintf(out->message, sizeof(out->message), "%s (hr=0x%08lX)", message, (unsigned long)hr);
        out->message[sizeof(out->message) - 1] = '\0';
    } else {
        set_str(out->message, sizeof(out->message), message);
    }
}

static void fail_cmd(omen_wmi_cmd_result_t* out, const char* category, const char* message, HRESULT hr) {
    out->ok = 0;
    set_str(out->category, sizeof(out->category), category);
    if (hr != S_OK) {
        _snprintf(out->message, sizeof(out->message), "%s (hr=0x%08lX)", message, (unsigned long)hr);
        out->message[sizeof(out->message) - 1] = '\0';
    } else {
        set_str(out->message, sizeof(out->message), message);
    }
}

static HRESULT connect_wmi(IWbemServices** out_svc, IWbemClassObject** out_bios, BSTR* out_path, IWbemClassObject** out_data_in_cls) {
    *out_svc = NULL;
    *out_bios = NULL;
    *out_path = NULL;
    *out_data_in_cls = NULL;

    IWbemLocator* loc = NULL;
    HRESULT hr = CoCreateInstance(&CLSID_WbemLocator, NULL, CLSCTX_INPROC_SERVER, &IID_IWbemLocator, (void**)&loc);
    if (FAILED(hr) || !loc) {
        return FAILED(hr) ? hr : E_FAIL;
    }

    BSTR ns = SysAllocString(L"ROOT\\WMI");
    IWbemServices* svc = NULL;
    hr = IWbemLocator_ConnectServer(loc, ns, NULL, NULL, NULL, 0, NULL, NULL, &svc);
    SysFreeString(ns);
    IWbemLocator_Release(loc);
    if (FAILED(hr) || !svc) {
        return FAILED(hr) ? hr : E_FAIL;
    }

    hr = CoSetProxyBlanket(
        (IUnknown*)svc,
        RPC_C_AUTHN_WINNT,
        RPC_C_AUTHZ_NONE,
        NULL,
        RPC_C_AUTHN_LEVEL_CALL,
        RPC_C_IMP_LEVEL_IMPERSONATE,
        NULL,
        EOAC_NONE
    );
    if (FAILED(hr)) {
        IWbemServices_Release(svc);
        return hr;
    }

    BSTR cls_datain = SysAllocString(L"hpqBDataIn");
    IWbemClassObject* data_in_cls = NULL;
    hr = IWbemServices_GetObject(svc, cls_datain, 0, NULL, &data_in_cls, NULL);
    SysFreeString(cls_datain);
    if (FAILED(hr) || !data_in_cls) {
        IWbemServices_Release(svc);
        return FAILED(hr) ? hr : WBEM_E_NOT_FOUND;
    }

    BSTR wql = SysAllocString(L"WQL");
    BSTR query = SysAllocString(L"SELECT * FROM hpqBIntM");
    IEnumWbemClassObject* enumerator = NULL;
    hr = IWbemServices_ExecQuery(svc, wql, query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, NULL, &enumerator);
    SysFreeString(wql);
    SysFreeString(query);
    if (FAILED(hr) || !enumerator) {
        IWbemClassObject_Release(data_in_cls);
        IWbemServices_Release(svc);
        return FAILED(hr) ? hr : WBEM_E_NOT_FOUND;
    }

    IWbemClassObject* bios_obj = NULL;
    ULONG returned = 0;
    hr = IEnumWbemClassObject_Next(enumerator, 2000, 1, &bios_obj, &returned);
    IEnumWbemClassObject_Release(enumerator);
    if (FAILED(hr) || returned == 0 || !bios_obj) {
        IWbemClassObject_Release(data_in_cls);
        IWbemServices_Release(svc);
        return WBEM_E_NOT_FOUND;
    }

    VARIANT v_path;
    VariantInit(&v_path);
    hr = IWbemClassObject_Get(bios_obj, L"__PATH", 0, &v_path, NULL, NULL);
    if (FAILED(hr) || V_VT(&v_path) != VT_BSTR || V_BSTR(&v_path) == NULL) {
        VariantClear(&v_path);
        IWbemClassObject_Release(bios_obj);
        IWbemClassObject_Release(data_in_cls);
        IWbemServices_Release(svc);
        return FAILED(hr) ? hr : E_FAIL;
    }

    *out_svc = svc;
    *out_bios = bios_obj;
    *out_path = SysAllocString(V_BSTR(&v_path));
    *out_data_in_cls = data_in_cls;
    VariantClear(&v_path);
    return S_OK;
}

static HRESULT put_uint32_prop(IWbemClassObject* obj, LPCWSTR name, uint32_t value) {
    VARIANT v;
    VariantInit(&v);
    V_VT(&v) = VT_I4;
    V_I4(&v) = (LONG)value;
    HRESULT hr = IWbemClassObject_Put(obj, name, 0, &v, 0);
    VariantClear(&v);
    return hr;
}

static HRESULT put_byte_array_prop(IWbemClassObject* obj, LPCWSTR name, const uint8_t* data, uint32_t len) {
    SAFEARRAYBOUND bound;
    bound.lLbound = 0;
    bound.cElements = len;
    SAFEARRAY* psa = SafeArrayCreate(VT_UI1, 1, &bound);
    if (!psa) return E_OUTOFMEMORY;

    void* raw = NULL;
    HRESULT hr = SafeArrayAccessData(psa, &raw);
    if (FAILED(hr)) {
        SafeArrayDestroy(psa);
        return hr;
    }
    if (len > 0 && data != NULL) {
        memcpy(raw, data, len);
    }
    SafeArrayUnaccessData(psa);

    VARIANT v;
    VariantInit(&v);
    V_VT(&v) = VT_ARRAY | VT_UI1;
    V_ARRAY(&v) = psa;
    hr = IWbemClassObject_Put(obj, name, 0, &v, 0);
    VariantClear(&v);
    return hr;
}

static int32_t invoke_bios_method(
    IWbemServices* svc,
    BSTR obj_path,
    IWbemClassObject* data_in_cls,
    LPCWSTR method_name_w,
    uint32_t command,
    uint32_t command_type,
    const uint8_t* payload,
    uint32_t payload_len,
    uint8_t out_data[128],
    uint32_t* out_ret_code,
    char* err_category,
    char* err_message
) {
    *out_ret_code = 0;
    memset(out_data, 0, 128);

    BSTR cls_name = SysAllocString(L"hpqBIntM");
    BSTR method_name = SysAllocString(method_name_w);
    IWbemClassObject* bios_cls = NULL;
    HRESULT hr = IWbemServices_GetObject(svc, cls_name, 0, NULL, &bios_cls, NULL);
    SysFreeString(cls_name);
    if (FAILED(hr) || !bios_cls) {
        SysFreeString(method_name);
        set_str(err_category, 64, "wmi-error");
        set_str(err_message, 256, "Failed to locate hpqBIntM class definition.");
        return 0;
    }

    IWbemClassObject* in_sig = NULL;
    hr = IWbemClassObject_GetMethod(bios_cls, method_name, 0, &in_sig, NULL);
    IWbemClassObject_Release(bios_cls);
    if (FAILED(hr) || !in_sig) {
        SysFreeString(method_name);
        set_str(err_category, 64, "wmi-error");
        set_str(err_message, 256, "Requested hpqBIOSInt method not found on hpqBIntM.");
        return 0;
    }

    IWbemClassObject* in_params = NULL;
    hr = IWbemClassObject_SpawnInstance(in_sig, 0, &in_params);
    IWbemClassObject_Release(in_sig);
    if (FAILED(hr) || !in_params) {
        SysFreeString(method_name);
        set_str(err_category, 64, "wmi-error");
        set_str(err_message, 256, "Failed to spawn hpqBIOSInt input instance.");
        return 0;
    }

    IWbemClassObject* data_in = NULL;
    hr = IWbemClassObject_SpawnInstance(data_in_cls, 0, &data_in);
    if (FAILED(hr) || !data_in) {
        IWbemClassObject_Release(in_params);
        SysFreeString(method_name);
        set_str(err_category, 64, "wmi-error");
        set_str(err_message, 256, "Failed to spawn hpqBDataIn instance.");
        return 0;
    }

    put_byte_array_prop(data_in, L"Sign", OMEN_SIGN, 4);
    put_uint32_prop(data_in, L"Command", command);
    put_uint32_prop(data_in, L"CommandType", command_type);
    put_uint32_prop(data_in, L"Size", payload_len);
    put_byte_array_prop(data_in, L"hpqBData", payload, payload_len);

    VARIANT v_in;
    VariantInit(&v_in);
    V_VT(&v_in) = VT_UNKNOWN;
    V_UNKNOWN(&v_in) = (IUnknown*)data_in;
    IUnknown_AddRef((IUnknown*)data_in);
    IWbemClassObject_Put(in_params, L"InData", 0, &v_in, 0);
    VariantClear(&v_in);
    IWbemClassObject_Release(data_in);

    IWbemClassObject* out_params = NULL;
    hr = IWbemServices_ExecMethod(svc, obj_path, method_name, 0, NULL, in_params, &out_params, NULL);
    IWbemClassObject_Release(in_params);
    SysFreeString(method_name);
    if (FAILED(hr) || !out_params) {
        set_str(err_category, 64, (hr == WBEM_E_ACCESS_DENIED || hr == E_ACCESSDENIED) ? "access-denied" : "wmi-error");
        _snprintf(err_message, 256, "hpqBIOSInt failed (cmd=0x%X, type=0x%X, hr=0x%08lX)", (unsigned)command, (unsigned)command_type, (unsigned long)hr);
        err_message[255] = '\0';
        return 0;
    }

    VARIANT v_out;
    VariantInit(&v_out);
    hr = IWbemClassObject_Get(out_params, L"OutData", 0, &v_out, NULL, NULL);
    IWbemClassObject_Release(out_params);
    if (FAILED(hr) || V_VT(&v_out) != VT_UNKNOWN || V_UNKNOWN(&v_out) == NULL) {
        VariantClear(&v_out);
        set_str(err_category, 64, "malformed-output");
        set_str(err_message, 256, "WMI call returned empty OutData.");
        return 0;
    }

    IWbemClassObject* out_obj = NULL;
    hr = IUnknown_QueryInterface(V_UNKNOWN(&v_out), &IID_IWbemClassObject, (void**)&out_obj);
    VariantClear(&v_out);
    if (FAILED(hr) || !out_obj) {
        set_str(err_category, 64, "malformed-output");
        set_str(err_message, 256, "Failed to read OutData interface.");
        return 0;
    }

    VARIANT v_ret;
    VariantInit(&v_ret);
    hr = IWbemClassObject_Get(out_obj, L"rwReturnCode", 0, &v_ret, NULL, NULL);
    if (FAILED(hr)) {
        VariantClear(&v_ret);
        IWbemClassObject_Release(out_obj);
        set_str(err_category, 64, "malformed-output");
        set_str(err_message, 256, "OutData did not contain rwReturnCode.");
        return 0;
    }

    uint32_t rw_code = (V_VT(&v_ret) == VT_UI4) ? (uint32_t)V_UI4(&v_ret) : (uint32_t)V_I4(&v_ret);
    VariantClear(&v_ret);
    *out_ret_code = rw_code;

    if (rw_code != 0) {
        IWbemClassObject_Release(out_obj);
        set_str(err_category, 64, "bios-error");
        _snprintf(err_message, 256, "BIOS returned code 0x%02X for command 0x%X", (unsigned)rw_code, (unsigned)command_type);
        err_message[255] = '\0';
        return 0;
    }

    VARIANT v_data;
    VariantInit(&v_data);
    hr = IWbemClassObject_Get(out_obj, L"Data", 0, &v_data, NULL, NULL);
    IWbemClassObject_Release(out_obj);
    if (SUCCEEDED(hr) && (V_VT(&v_data) & VT_ARRAY) && V_ARRAY(&v_data) != NULL) {
        SAFEARRAY* psa = V_ARRAY(&v_data);
        LONG lbound = 0, ubound = -1;
        SafeArrayGetLBound(psa, 1, &lbound);
        SafeArrayGetUBound(psa, 1, &ubound);
        void* raw = NULL;
        if (SUCCEEDED(SafeArrayAccessData(psa, &raw))) {
            LONG elems = (ubound >= lbound) ? (ubound - lbound + 1) : 0;
            if (elems > 128) elems = 128;
            if (elems > 0 && raw != NULL) {
                memcpy(out_data, raw, (size_t)elems);
            }
            SafeArrayUnaccessData(psa);
        }
    }
    VariantClear(&v_data);
    return 1;
}

static int32_t invoke_bios_128(
    IWbemServices* svc,
    BSTR obj_path,
    IWbemClassObject* data_in_cls,
    uint32_t command_type,
    const uint8_t* payload,
    uint32_t payload_len,
    uint8_t out_data[128],
    uint32_t* out_ret_code,
    char* err_category,
    char* err_message
) {
    return invoke_bios_method(
        svc, obj_path, data_in_cls, L"hpqBIOSInt128",
        OMEN_BIOS_COMMAND, command_type, payload, payload_len,
        out_data, out_ret_code, err_category, err_message
    );
}

int32_t omen_wmi_probe(omen_wmi_probe_result_t* out) {
    if (!out) return 0;
    memset(out, 0, sizeof(*out));

    HRESULT init_hr = CoInitializeEx(NULL, COINIT_MULTITHREADED);
    bool should_uninit = (init_hr == S_OK || init_hr == S_FALSE);

    IWbemServices* svc = NULL;
    IWbemClassObject* bios = NULL;
    IWbemClassObject* data_in_cls = NULL;
    BSTR obj_path = NULL;
    HRESULT hr = connect_wmi(&svc, &bios, &obj_path, &data_in_cls);
    if (FAILED(hr)) {
        fail_probe(out, (hr == WBEM_E_NOT_FOUND) ? "wmi-missing" : "wmi-error",
            "OMEN WMI hpqBIntM is unavailable on this host.", hr);
        if (should_uninit) CoUninitialize();
        return 0;
    }

    uint8_t zero_payload[4] = { 0, 0, 0, 0 };
    uint32_t ret_code = 0;

    if (!invoke_bios_128(svc, obj_path, data_in_cls, OMEN_CMD_SYSTEM_DESIGN, zero_payload, 4,
            out->design_data, &ret_code, out->category, out->message)) {
        out->bios_return_code = ret_code;
        goto cleanup;
    }
    if ((out->design_data[4] & 0x01) == 0) {
        fail_probe(out, "unsupported-hardware", "OMEN WMI present, but SwFanControl bit is disabled.", S_OK);
        goto cleanup;
    }
    if (!invoke_bios_128(svc, obj_path, data_in_cls, OMEN_CMD_FAN_STATE, zero_payload, 4,
            out->fan_state, &ret_code, out->category, out->message)) {
        out->bios_return_code = ret_code;
        goto cleanup;
    }
    if (!invoke_bios_128(svc, obj_path, data_in_cls, OMEN_CMD_FAN_TYPE, zero_payload, 4,
            out->fan_types, &ret_code, out->category, out->message)) {
        out->bios_return_code = ret_code;
        goto cleanup;
    }
    if (!invoke_bios_128(svc, obj_path, data_in_cls, OMEN_CMD_CURRENT_LEVELS, zero_payload, 4,
            out->current_levels, &ret_code, out->category, out->message)) {
        out->bios_return_code = ret_code;
        goto cleanup;
    }
    if (!invoke_bios_128(svc, obj_path, data_in_cls, OMEN_CMD_FAN_TABLE, zero_payload, 4,
            out->fan_table, &ret_code, out->category, out->message)) {
        out->bios_return_code = ret_code;
        goto cleanup;
    }

    out->ok = 1;
    set_str(out->category, sizeof(out->category), "ok");
    set_str(out->message, sizeof(out->message), "OMEN WMI read probe succeeded.");

cleanup:
    if (obj_path) SysFreeString(obj_path);
    if (data_in_cls) IWbemClassObject_Release(data_in_cls);
    if (bios) IWbemClassObject_Release(bios);
    if (svc) IWbemServices_Release(svc);
    if (should_uninit) CoUninitialize();
    return out->ok;
}

int32_t omen_wmi_invoke_ex(uint32_t command, uint32_t command_type, const uint8_t* payload, uint32_t payload_len, omen_wmi_cmd_result_t* out) {
    if (!out) return 0;
    memset(out, 0, sizeof(*out));
    if (command == 0) command = OMEN_BIOS_COMMAND;

    HRESULT init_hr = CoInitializeEx(NULL, COINIT_MULTITHREADED);
    bool should_uninit = (init_hr == S_OK || init_hr == S_FALSE);

    IWbemServices* svc = NULL;
    IWbemClassObject* bios = NULL;
    IWbemClassObject* data_in_cls = NULL;
    BSTR obj_path = NULL;
    HRESULT hr = connect_wmi(&svc, &bios, &obj_path, &data_in_cls);
    if (FAILED(hr)) {
        fail_cmd(out, (hr == WBEM_E_NOT_FOUND) ? "wmi-missing" : "wmi-error",
            "OMEN WMI hpqBIntM is unavailable on this host.", hr);
        if (should_uninit) CoUninitialize();
        return 0;
    }

    uint32_t ret_code = 0;
    int32_t ok = invoke_bios_method(
        svc, obj_path, data_in_cls, L"hpqBIOSInt128",
        command, command_type, payload, payload_len,
        out->out_data, &ret_code, out->category, out->message
    );
    /* BIOS code 5 means output buffer size mismatch on 4-byte queries; fall back cleanly to hpqBIOSInt4. */
    if (!ok && ret_code == 5u) {
        ret_code = 0;
        ok = invoke_bios_method(
            svc, obj_path, data_in_cls, L"hpqBIOSInt4",
            command, command_type, payload, payload_len,
            out->out_data, &ret_code, out->category, out->message
        );
    }

    if (ok) {
        out->ok = 1;
        set_str(out->category, sizeof(out->category), "ok");
        set_str(out->message, sizeof(out->message), "ok");
    } else {
        out->bios_return_code = ret_code;
    }

    if (obj_path) SysFreeString(obj_path);
    if (data_in_cls) IWbemClassObject_Release(data_in_cls);
    if (bios) IWbemClassObject_Release(bios);
    if (svc) IWbemServices_Release(svc);
    if (should_uninit) CoUninitialize();
    return out->ok;
}

int32_t omen_wmi_invoke(uint32_t command_type, const uint8_t* payload, uint32_t payload_len, omen_wmi_cmd_result_t* out) {
    return omen_wmi_invoke_ex(OMEN_BIOS_COMMAND, command_type, payload, payload_len, out);
}

int32_t omen_detect_ogh(omen_ogh_scan_result_t* out) {
    if (!out) return 0;
    memset(out, 0, sizeof(*out));

    static const struct {
        LPCWSTR svc_name;
        const char* ascii_name;
    } known_services[] = {
        { L"HPOmenCap", "HPOmenCap" },
        { L"HPOmenCommandCenter", "HPOmenCommandCenter" },
        { L"HPSystemEventUtility", "HPSystemEventUtility" },
        { L"HPAppHelperCap", "HPAppHelperCap" },
    };

    SC_HANDLE scm = OpenSCManagerW(NULL, NULL, SC_MANAGER_CONNECT);
    if (scm) {
        for (size_t i = 0; i < sizeof(known_services) / sizeof(known_services[0]); i++) {
            SC_HANDLE svc = OpenServiceW(scm, known_services[i].svc_name, SERVICE_QUERY_STATUS);
            if (!svc) continue;
            out->installed = 1;
            SERVICE_STATUS st;
            if (QueryServiceStatus(svc, &st) && st.dwCurrentState == SERVICE_RUNNING) {
                out->running = 1;
                append_csv(out->services, sizeof(out->services), known_services[i].ascii_name);
            }
            CloseServiceHandle(svc);
        }
        CloseServiceHandle(scm);
    }

    static const struct {
        LPCWSTR exe_name;
        const char* ascii_name;
        int is_tuning_tool;
    } known_procs[] = {
        { L"OmenCommandCenterBackground.exe", "OmenCommandCenterBackground", 0 },
        { L"OmenCap.exe", "OmenCap", 0 },
        { L"OmenCommandCenter.exe", "OmenCommandCenter", 0 },
        { L"OMEN Command Center.exe", "OMEN Command Center", 0 },
        { L"omenmqtt.exe", "omenmqtt", 0 },
        { L"OmenInstallMonitor.exe", "OmenInstallMonitor", 0 },
        { L"OmenLightStudio.exe", "OmenLightStudio", 0 },
        { L"ThrottleStop.exe", "ThrottleStop", 1 },
        { L"XTU.exe", "Intel XTU", 1 },
        { L"XTU3Service.exe", "XTU3Service", 1 },
    };

    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snap != INVALID_HANDLE_VALUE) {
        PROCESSENTRY32W pe;
        pe.dwSize = sizeof(pe);
        if (Process32FirstW(snap, &pe)) {
            do {
                for (size_t i = 0; i < sizeof(known_procs) / sizeof(known_procs[0]); i++) {
                    if (_wcsicmp(pe.szExeFile, known_procs[i].exe_name) == 0) {
                        if (known_procs[i].is_tuning_tool) {
                            append_csv(out->tuning_tools, sizeof(out->tuning_tools), known_procs[i].ascii_name);
                        } else {
                            out->installed = 1;
                            out->running = 1;
                            append_csv(out->processes, sizeof(out->processes), known_procs[i].ascii_name);
                        }
                        break;
                    }
                }
            } while (Process32NextW(snap, &pe));
        }
        CloseHandle(snap);
    }
    return 1;
}
