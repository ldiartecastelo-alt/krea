#![no_std]
use core::ffi::c_void;

#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! { loop {} }

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeVersion(_env: *mut c_void, _class: *mut c_void) -> i32 { 1 }

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativePressureCurve(_env: *mut c_void, _class: *mut c_void, pressure: f32, curve: f32) -> f32 {
    let p = if pressure < 0.0 { 0.0 } else if pressure > 1.0 { 1.0 } else { pressure };
    let c = if curve < 0.2 { 0.2 } else if curve > 3.0 { 3.0 } else { curve };
    let n = c as u32;
    let frac = c - (n as f32);
    let mut a = p;
    if n == 0 { a = 1.0; }
    let mut i = 1;
    while i < n { a *= p; i += 1; }
    let b = a * p;
    let v = a + (b - a) * frac;
    if v < 0.02 { 0.02 } else if v > 1.0 { 1.0 } else { v }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeClamp(_env: *mut c_void, _class: *mut c_void, value: f32, minv: f32, maxv: f32) -> f32 {
    if value < minv { minv } else if value > maxv { maxv } else { value }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeLerp(_env: *mut c_void, _class: *mut c_void, a: f32, b: f32, t: f32) -> f32 {
    let tt = if t < 0.0 { 0.0 } else if t > 1.0 { 1.0 } else { t };
    a + (b - a) * tt
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeBlendAlpha(_env: *mut c_void, _class: *mut c_void, dst: i32, src: i32, alpha: f32) -> i32 {
    let a = if alpha < 0.0 { 0.0 } else if alpha > 1.0 { 1.0 } else { alpha };
    let d = dst as u32;
    let s = src as u32;
    let inv = 1.0 - a;
    let r = (((d >> 24) & 255) as f32 * inv + ((s >> 24) & 255) as f32 * a) as u32;
    let g = (((d >> 16) & 255) as f32 * inv + ((s >> 16) & 255) as f32 * a) as u32;
    let b = (((d >> 8) & 255) as f32 * inv + ((s >> 8) & 255) as f32 * a) as u32;
    let al = ((d & 255) as f32 * inv + (s & 255) as f32 * a) as u32;
    ((r << 24) | (g << 16) | (b << 8) | al) as i32
}
