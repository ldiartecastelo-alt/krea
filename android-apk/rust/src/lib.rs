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
