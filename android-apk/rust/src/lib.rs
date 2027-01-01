use core::ffi::c_void;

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

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeLuma(_env: *mut c_void, _class: *mut c_void, pixel: i32) -> i32 {
    let p = pixel as u32;
    let r = ((p >> 24) & 255) as i32;
    let g = ((p >> 16) & 255) as i32;
    let b = ((p >> 8) & 255) as i32;
    let y = (r * 77 + g * 150 + b * 29) >> 8;
    let v = if y < 0 { 0 } else if y > 255 { 255 } else { y };
    ((v << 24) | (v << 16) | (v << 8) | (p & 255) as i32) as i32
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeInvertRgb(_env: *mut c_void, _class: *mut c_void, pixel: i32) -> i32 {
    let p = pixel as u32;
    let r = 255 - ((p >> 24) & 255);
    let g = 255 - ((p >> 16) & 255);
    let b = 255 - ((p >> 8) & 255);
    ((r << 24) | (g << 16) | (b << 8) | (p & 255)) as i32
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeLerpRgb(_env: *mut c_void, _class: *mut c_void, a: i32, b: i32, t: f32) -> i32 {
    let tt = if t < 0.0 { 0.0 } else if t > 1.0 { 1.0 } else { t };
    let pa = a as u32; let pb = b as u32;
    let inv = 1.0 - tt;
    let r = ((((pa >> 24) & 255) as f32 * inv) + (((pb >> 24) & 255) as f32 * tt)) as u32;
    let g = ((((pa >> 16) & 255) as f32 * inv) + (((pb >> 16) & 255) as f32 * tt)) as u32;
    let bl = ((((pa >> 8) & 255) as f32 * inv) + (((pb >> 8) & 255) as f32 * tt)) as u32;
    let al = (((pa & 255) as f32 * inv) + ((pb & 255) as f32 * tt)) as u32;
    ((r << 24) | (g << 16) | (bl << 8) | al) as i32
}

use core::ffi::c_void as jni_void;

unsafe fn jni_fn<T: Copy>(env: *mut c_void, idx: usize) -> T {
    let table = *(env as *const *const *const c_void);
    let f = *table.add(idx);
    std::mem::transmute_copy(&f)
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeScaleNearest(
    env: *mut c_void,
    _class: *mut c_void,
    src: *mut c_void,
    sw: i32, sh: i32, dw: i32, dh: i32,
) -> *mut c_void {
    unsafe {
        if sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0 { return std::ptr::null_mut(); }
        let get_len: extern "system" fn(*mut c_void, *mut c_void) -> i32 = jni_fn(env, 171);
        let get_elems: extern "system" fn(*mut c_void, *mut c_void, *mut i8) -> *mut i8 = jni_fn(env, 184);
        let release: extern "system" fn(*mut c_void, *mut c_void, *mut i8, i32) = jni_fn(env, 192);
        let new_arr: extern "system" fn(*mut c_void, i32) -> *mut c_void = jni_fn(env, 176);
        let set_region: extern "system" fn(*mut c_void, *mut c_void, i32, i32, *const i8) = jni_fn(env, 208);
        let len = get_len(env, src) as usize;
        let need_in = (sw as usize) * (sh as usize) * 4;
        if len < need_in { return std::ptr::null_mut(); }
        let ptr = get_elems(env, src, std::ptr::null_mut());
        if ptr.is_null() { return std::ptr::null_mut(); }
        let input = std::slice::from_raw_parts(ptr as *const u8, need_in);
        let swu = sw as usize; let shu = sh as usize; let dwu = dw as usize; let dhu = dh as usize;
        let mut out = vec![0u8; dwu * dhu * 4];
        for y in 0..dhu {
            let sy = ((y * shu) / dhu).min(shu - 1);
            for x in 0..dwu {
                let sx = ((x * swu) / dwu).min(swu - 1);
                let si = (sy * swu + sx) * 4;
                let di = (y * dwu + x) * 4;
                out[di..di + 4].copy_from_slice(&input[si..si + 4]);
            }
        }
        release(env, src, ptr, 2);
        let arr = new_arr(env, out.len() as i32);
        if arr.is_null() { return std::ptr::null_mut(); }
        set_region(env, arr, 0, out.len() as i32, out.as_ptr() as *const i8);
        arr
    }
}
