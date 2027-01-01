type jlong = i64;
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

struct JniBuf {
    env: *mut c_void,
    get_len: extern "system" fn(*mut c_void, *mut c_void) -> i32,
    get_elems: extern "system" fn(*mut c_void, *mut c_void, *mut i8) -> *mut i8,
    release: extern "system" fn(*mut c_void, *mut c_void, *mut i8, i32),
    new_arr: extern "system" fn(*mut c_void, i32) -> *mut c_void,
    set_region: extern "system" fn(*mut c_void, *mut c_void, i32, i32, *const i8),
}
impl JniBuf {
    unsafe fn new(env: *mut c_void) -> Self {
        Self {
            env,
            get_len: jni_fn(env, 171),
            get_elems: jni_fn(env, 184),
            release: jni_fn(env, 192),
            new_arr: jni_fn(env, 176),
            set_region: jni_fn(env, 208),
        }
    }
    unsafe fn read(&self, arr: *mut c_void) -> Option<Vec<u8>> {
        let len = (self.get_len)(self.env, arr) as usize;
        if len == 0 { return Some(Vec::new()); }
        let ptr = (self.get_elems)(self.env, arr, std::ptr::null_mut());
        if ptr.is_null() { return None; }
        let out = std::slice::from_raw_parts(ptr as *const u8, len).to_vec();
        (self.release)(self.env, arr, ptr, 2);
        Some(out)
    }
    unsafe fn write(&self, data: &[u8]) -> *mut c_void {
        let arr = (self.new_arr)(self.env, data.len() as i32);
        if arr.is_null() { return std::ptr::null_mut(); }
        (self.set_region)(self.env, arr, 0, data.len() as i32, data.as_ptr() as *const i8);
        arr
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeScaleBilinear(
    env: *mut c_void, _class: *mut c_void, src: *mut c_void, sw: i32, sh: i32, dw: i32, dh: i32,
) -> *mut c_void {
    unsafe {
        if sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0 { return std::ptr::null_mut(); }
        let j = JniBuf::new(env);
        let input = match j.read(src) { Some(v) => v, None => return std::ptr::null_mut() };
        let swu = sw as usize; let shu = sh as usize; let dwu = dw as usize; let dhu = dh as usize;
        if input.len() < swu * shu * 4 { return std::ptr::null_mut(); }
        let mut out = vec![0u8; dwu * dhu * 4];
        for y in 0..dhu {
            let fy = ((y as f32 + 0.5) * shu as f32 / dhu as f32) - 0.5;
            let y0 = if fy < 0.0 { 0 } else { fy as usize };
            let y1 = (y0 + 1).min(shu - 1);
            let wy = if fy < 0.0 { 0.0 } else { fy - y0 as f32 };
            for x in 0..dwu {
                let fx = ((x as f32 + 0.5) * swu as f32 / dwu as f32) - 0.5;
                let x0 = if fx < 0.0 { 0 } else { fx as usize };
                let x1 = (x0 + 1).min(swu - 1);
                let wx = if fx < 0.0 { 0.0 } else { fx - x0 as f32 };
                let di = (y * dwu + x) * 4;
                for c in 0..4 {
                    let p00 = input[(y0 * swu + x0) * 4 + c] as f32;
                    let p10 = input[(y0 * swu + x1) * 4 + c] as f32;
                    let p01 = input[(y1 * swu + x0) * 4 + c] as f32;
                    let p11 = input[(y1 * swu + x1) * 4 + c] as f32;
                    let top = p00 + (p10 - p00) * wx;
                    let bot = p01 + (p11 - p01) * wx;
                    out[di + c] = (top + (bot - top) * wy) as u8;
                }
            }
        }
        j.write(&out)
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeCrop(
    env: *mut c_void, _class: *mut c_void, src: *mut c_void, w: i32, h: i32, x: i32, y: i32, cw: i32, ch: i32,
) -> *mut c_void {
    unsafe {
        if w <= 0 || h <= 0 || cw <= 0 || ch <= 0 || x < 0 || y < 0 || x + cw > w || y + ch > h { return std::ptr::null_mut(); }
        let j = JniBuf::new(env);
        let input = match j.read(src) { Some(v) => v, None => return std::ptr::null_mut() };
        let wu = w as usize; let hu = h as usize; let cwu = cw as usize; let chu = ch as usize;
        if input.len() < wu * hu * 4 { return std::ptr::null_mut(); }
        let mut out = vec![0u8; cwu * chu * 4];
        for row in 0..chu {
            let src_i = ((y as usize + row) * wu + x as usize) * 4;
            let dst_i = row * cwu * 4;
            out[dst_i..dst_i + cwu * 4].copy_from_slice(&input[src_i..src_i + cwu * 4]);
        }
        j.write(&out)
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeRotate90(
    env: *mut c_void, _class: *mut c_void, src: *mut c_void, w: i32, h: i32, clockwise: i32,
) -> *mut c_void {
    unsafe {
        if w <= 0 || h <= 0 { return std::ptr::null_mut(); }
        let j = JniBuf::new(env);
        let input = match j.read(src) { Some(v) => v, None => return std::ptr::null_mut() };
        let wu = w as usize; let hu = h as usize;
        if input.len() < wu * hu * 4 { return std::ptr::null_mut(); }
        let mut out = vec![0u8; wu * hu * 4];
        for y in 0..hu {
            for x in 0..wu {
                let (nx, ny) = if clockwise != 0 { (hu - 1 - y, x) } else { (y, wu - 1 - x) };
                let si = (y * wu + x) * 4;
                let di = (ny * hu + nx) * 4;
                out[di..di + 4].copy_from_slice(&input[si..si + 4]);
            }
        }
        j.write(&out)
    }
}

fn blend_channel(d: f32, s: f32, mode: i32) -> f32 {
    let dn = d / 255.0; let sn = s / 255.0;
    let v = match mode {
        1 => dn * sn,
        2 => 1.0 - (1.0 - dn) * (1.0 - sn),
        3 => if dn < 0.5 { 2.0 * dn * sn } else { 1.0 - 2.0 * (1.0 - dn) * (1.0 - sn) },
        4 => dn + sn,
        5 => if dn < sn { dn } else { sn },
        6 => if dn > sn { dn } else { sn },
        7 => if dn > sn { dn - sn } else { sn - dn },
        8 => (1.0 - 2.0 * sn) * dn * dn + 2.0 * sn * dn,
        _ => sn,
    };
    let c = if v < 0.0 { 0.0 } else if v > 1.0 { 1.0 } else { v };
    c * 255.0
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeBlendBuffer(
    env: *mut c_void, _class: *mut c_void, dst_arr: *mut c_void, src_arr: *mut c_void,
    w: i32, h: i32, mode: i32, opacity: f32,
) -> *mut c_void {
    unsafe {
        if w <= 0 || h <= 0 { return std::ptr::null_mut(); }
        let j = JniBuf::new(env);
        let dst = match j.read(dst_arr) { Some(v) => v, None => return std::ptr::null_mut() };
        let src = match j.read(src_arr) { Some(v) => v, None => return std::ptr::null_mut() };
        let n = (w as usize) * (h as usize) * 4;
        if dst.len() < n || src.len() < n { return std::ptr::null_mut(); }
        let op = if opacity < 0.0 { 0.0 } else if opacity > 1.0 { 1.0 } else { opacity };
        let mut out = dst.clone();
        for i in 0..(n / 4) {
            let o = i * 4;
            let sa = (src[o + 3] as f32 / 255.0) * op;
            if sa <= 0.0 { continue; }
            let da = dst[o + 3] as f32 / 255.0;
            let oa = sa + da * (1.0 - sa);
            if oa <= 0.0 { continue; }
            for c in 0..3 {
                let d = dst[o + c] as f32; let s = src[o + c] as f32;
                let blended = blend_channel(d, s, mode);
                let mixed = d * (1.0 - sa) + blended * sa;
                let a = if oa > 0.0 { (mixed / oa) } else { 0.0 };
                out[o + c] = if a < 0.0 { 0 } else if a > 255.0 { 255 } else { a as u8 };
            }
            out[o + 3] = if oa * 255.0 > 255.0 { 255 } else { (oa * 255.0) as u8 };
        }
        j.write(&out)
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeAdjustBuffer(
    env: *mut c_void, _class: *mut c_void, src_arr: *mut c_void,
    w: i32, h: i32, op: i32, p1: f32, p2: f32,
) -> *mut c_void {
    unsafe {
        if w <= 0 || h <= 0 { return std::ptr::null_mut(); }
        let j = JniBuf::new(env);
        let src = match j.read(src_arr) { Some(v) => v, None => return std::ptr::null_mut() };
        let n = (w as usize) * (h as usize) * 4;
        if src.len() < n { return std::ptr::null_mut(); }
        let mut out = src.clone();
        let v1 = p1; let v2 = p2;
        for i in 0..(n / 4) {
            let o = i * 4;
            let r = src[o] as f32; let g = src[o + 1] as f32; let b = src[o + 2] as f32;
            let a = src[o + 3];
            let (mut nr, mut ng, mut nb) = (r, g, b);
            match op {
                0 => { // brillo: p1 = delta (-255..255)
                    nr = r + v1; ng = g + v1; nb = b + v1;
                }
                1 => { // contraste: p1 = factor (0..2)
                    let f = if v1 < 0.0 { 0.0 } else if v1 > 4.0 { 4.0 } else { v1 };
                    nr = (r - 128.0) * f + 128.0; ng = (g - 128.0) * f + 128.0; nb = (b - 128.0) * f + 128.0;
                }
                2 => { // saturacion: p1 = 0..2
                    let s = if v1 < 0.0 { 0.0 } else if v1 > 3.0 { 3.0 } else { v1 };
                    let lum = 0.299 * r + 0.587 * g + 0.114 * b;
                    nr = lum + (r - lum) * s; ng = lum + (g - lum) * s; nb = lum + (b - lum) * s;
                }
                3 => { // escala de grises
                    let lum = 0.299 * r + 0.587 * g + 0.114 * b;
                    nr = lum; ng = lum; nb = lum;
                }
                4 => { nr = 255.0 - r; ng = 255.0 - g; nb = 255.0 - b; }
                5 => { // umbral: p1 = umbral (0..255)
                    let lum = 0.299 * r + 0.587 * g + 0.114 * b;
                    let val = if lum >= v1 { 255.0 } else { 0.0 };
                    nr = val; ng = val; nb = val;
                }
                6 => { // sepia
                    nr = r * 0.393 + g * 0.769 + b * 0.189;
                    ng = r * 0.349 + g * 0.686 + b * 0.168;
                    nb = r * 0.272 + g * 0.534 + b * 0.131;
                }
                _ => { let k = if v1 == 0.0 { 1.0 } else { v1 }; nr = r * k; ng = g * k; nb = b * k; }
            }
            out[o] = nr.clamp(0.0, 255.0) as u8;
            out[o + 1] = ng.clamp(0.0, 255.0) as u8;
            out[o + 2] = nb.clamp(0.0, 255.0) as u8;
            out[o + 3] = a;
        }
        j.write(&out)
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeStampBuffer(
    env: *mut c_void, _class: *mut c_void, src_arr: *mut c_void,
    w: i32, h: i32, cx: f32, cy: f32, radius: f32,
    color: i32, alpha: f32, hardness: f32,
) -> *mut c_void {
    unsafe {
        if w <= 0 || h <= 0 || radius <= 0.0 { return std::ptr::null_mut(); }
        let j = JniBuf::new(env);
        let src = match j.read(src_arr) { Some(v) => v, None => return std::ptr::null_mut() };
        let wu = w as usize; let hu = h as usize;
        if src.len() < wu * hu * 4 { return std::ptr::null_mut(); }
        let mut out = src.clone();
        let c = color as u32;
        let sr = ((c >> 24) & 255) as f32;
        let sg = ((c >> 16) & 255) as f32;
        let sb = ((c >> 8) & 255) as f32;
        let a_global = alpha.clamp(0.0, 1.0);
        let hard = hardness.clamp(0.0, 1.0);
        let x0 = ((cx - radius).floor() as i32).max(0) as usize;
        let y0 = ((cy - radius).floor() as i32).max(0) as usize;
        let x1 = ((cx + radius).ceil() as i32).min(w - 1).max(0) as usize;
        let y1 = ((cy + radius).ceil() as i32).min(h - 1).max(0) as usize;
        if x1 < x0 || y1 < y0 { return j.write(&out); }
        let soft = (1.0 - hard).max(0.0001) * radius;
        for y in y0..=y1 {
            for x in x0..=x1 {
                let dx = x as f32 + 0.5 - cx; let dy = y as f32 + 0.5 - cy;
                let dist = (dx * dx + dy * dy).sqrt();
                if dist > radius { continue; }
                let cover = if hard >= 0.999 { 1.0 } else { ((radius - dist) / soft).clamp(0.0, 1.0) };
                let sa = a_global * cover;
                if sa <= 0.0 { continue; }
                let o = (y * wu + x) * 4;
                let da = out[o + 3] as f32 / 255.0;
                let oa = sa + da * (1.0 - sa);
                if oa <= 0.0 { continue; }
                out[o] = ((out[o] as f32 * (1.0 - sa) + sr * sa) / oa).clamp(0.0, 255.0) as u8;
                out[o + 1] = ((out[o + 1] as f32 * (1.0 - sa) + sg * sa) / oa).clamp(0.0, 255.0) as u8;
                out[o + 2] = ((out[o + 2] as f32 * (1.0 - sa) + sb * sa) / oa).clamp(0.0, 255.0) as u8;
                out[o + 3] = (oa * 255.0).clamp(0.0, 255.0) as u8;
            }
        }
        j.write(&out)
    }
}

fn stamp_one(buf: &mut [u8], wu: usize, hu: usize, cx: f32, cy: f32, radius: f32, sr: f32, sg: f32, sb: f32, a_global: f32, hard: f32) {
    if radius <= 0.0 { return; }
    let x0 = ((cx - radius).floor() as i32).max(0) as usize;
    let y0 = ((cy - radius).floor() as i32).max(0) as usize;
    let x1 = ((cx + radius).ceil() as i32).min(wu as i32 - 1).max(0) as usize;
    let y1 = ((cy + radius).ceil() as i32).min(hu as i32 - 1).max(0) as usize;
    if x1 < x0 || y1 < y0 { return; }
    let soft = (1.0 - hard).max(0.0001) * radius;
    for y in y0..=y1 {
        for x in x0..=x1 {
            let dx = x as f32 + 0.5 - cx; let dy = y as f32 + 0.5 - cy;
            let dist = (dx * dx + dy * dy).sqrt();
            if dist > radius { continue; }
            let cover = if hard >= 0.999 { 1.0 } else { ((radius - dist) / soft).clamp(0.0, 1.0) };
            let sa = a_global * cover;
            if sa <= 0.0 { continue; }
            let o = (y * wu + x) * 4;
            let da = buf[o + 3] as f32 / 255.0;
            let oa = sa + da * (1.0 - sa);
            if oa <= 0.0 { continue; }
            buf[o] = ((buf[o] as f32 * (1.0 - sa) + sr * sa) / oa).clamp(0.0, 255.0) as u8;
            buf[o + 1] = ((buf[o + 1] as f32 * (1.0 - sa) + sg * sa) / oa).clamp(0.0, 255.0) as u8;
            buf[o + 2] = ((buf[o + 2] as f32 * (1.0 - sa) + sb * sa) / oa).clamp(0.0, 255.0) as u8;
            buf[o + 3] = (oa * 255.0).clamp(0.0, 255.0) as u8;
        }
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeStampLine(
    env: *mut c_void, _class: *mut c_void, src_arr: *mut c_void,
    w: i32, h: i32, x0: f32, y0: f32, x1: f32, y1: f32,
    radius: f32, color: i32, alpha: f32, hardness: f32, spacing: f32, pressure0: f32, pressure1: f32,
) -> *mut c_void {
    unsafe {
        if w <= 0 || h <= 0 || radius <= 0.0 { return std::ptr::null_mut(); }
        let j = JniBuf::new(env);
        let mut src = match j.read(src_arr) { Some(v) => v, None => return std::ptr::null_mut() };
        let wu = w as usize; let hu = h as usize;
        if src.len() < wu * hu * 4 { return std::ptr::null_mut(); }
        let c = color as u32;
        let sr = ((c >> 24) & 255) as f32;
        let sg = ((c >> 16) & 255) as f32;
        let sb = ((c >> 8) & 255) as f32;
        let a_global = alpha.clamp(0.0, 1.0);
        let hard = hardness.clamp(0.0, 1.0);
        let dx = x1 - x0; let dy = y1 - y0;
        let dist = (dx * dx + dy * dy).sqrt();
        let step = (spacing * 2.0).max(0.5);
        let count = if dist < 0.001 { 0 } else { (dist / step).ceil() as i32 };
        let p0 = pressure0.clamp(0.02, 1.0); let p1 = pressure1.clamp(0.02, 1.0);
        if count <= 0 {
            stamp_one(&mut src, wu, hu, x0, y0, radius * p0, sr, sg, sb, a_global, hard);
        } else {
            for i in 0..=count {
                let t = i as f32 / count as f32;
                let pr = p0 + (p1 - p0) * t;
                stamp_one(&mut src, wu, hu, x0 + dx * t, y0 + dy * t, radius * pr, sr, sg, sb, a_global, hard);
            }
        }
        j.write(&src)
    }
}

use std::sync::{OnceLock, Mutex};
fn buffer_table() -> &'static Mutex<Vec<usize>> {
    static TABLE: OnceLock<Mutex<Vec<usize>>> = OnceLock::new();
    TABLE.get_or_init(|| Mutex::new(Vec::new()))
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeCreateBuffer(
    env: *mut c_void, _class: *mut c_void, src_arr: *mut c_void,
) -> jlong {
    unsafe {
        let j = JniBuf::new(env);
        let src = match j.read(src_arr) { Some(v) => v, None => return -1 };
        let ptr = Box::into_raw(Box::new(src)) as usize;
        let mut t = buffer_table().lock().unwrap();
        t.push(ptr);
        (t.len() - 1) as jlong
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeFreeBuffer(_env: *mut c_void, _class: *mut c_void, handle: jlong) {
    let mut t = buffer_table().lock().unwrap();
    if handle >= 0 && (handle as usize) < t.len() {
        let ptr = t[handle as usize];
        if ptr != 0 { unsafe { drop(Box::from_raw(ptr as *mut Vec<u8>)); } t[handle as usize] = 0; }
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeReadBuffer(
    env: *mut c_void, _class: *mut c_void, handle: jlong,
) -> *mut c_void {
    unsafe {
        let ptr = { let t = buffer_table().lock().unwrap(); if handle < 0 || (handle as usize) >= t.len() { return std::ptr::null_mut(); } t[handle as usize] };
        if ptr == 0 { return std::ptr::null_mut(); }
        let data = (&*(ptr as *const Vec<u8>)).clone();
        let j = JniBuf::new(env);
        j.write(&data)
    }
}

#[no_mangle]
pub extern "system" fn Java_org_krea_estudio_KreaRust_nativeStampLineHandle(
    _env: *mut c_void, _class: *mut c_void, handle: jlong,
    w: i32, h: i32, x0: f32, y0: f32, x1: f32, y1: f32,
    radius: f32, color: i32, alpha: f32, hardness: f32, spacing: f32, pressure0: f32, pressure1: f32,
) -> i32 {
    let ptr = { let t = buffer_table().lock().unwrap(); if handle < 0 || (handle as usize) >= t.len() { return 0; } t[handle as usize] };
    if ptr == 0 || w <= 0 || h <= 0 || radius <= 0.0 { return 0; }
    unsafe {
        let buf = &mut *(ptr as *mut Vec<u8>);
        let wu = w as usize; let hu = h as usize;
        if buf.len() < wu * hu * 4 { return 0; }
        let c = color as u32;
        let sr = ((c >> 24) & 255) as f32; let sg = ((c >> 16) & 255) as f32; let sb = ((c >> 8) & 255) as f32;
        let ag = alpha.clamp(0.0, 1.0); let hard = hardness.clamp(0.0, 1.0);
        let dx = x1 - x0; let dy = y1 - y0; let dist = (dx * dx + dy * dy).sqrt();
        let step = (spacing * 2.0).max(0.5);
        let count = if dist < 0.001 { 0 } else { (dist / step).ceil() as i32 };
        let p0 = pressure0.clamp(0.02, 1.0); let p1 = pressure1.clamp(0.02, 1.0);
        if count <= 0 {
            stamp_one(buf, wu, hu, x0, y0, radius * p0, sr, sg, sb, ag, hard);
        } else {
            for i in 0..=count {
                let t = i as f32 / count as f32;
                let pr = p0 + (p1 - p0) * t;
                stamp_one(buf, wu, hu, x0 + dx * t, y0 + dy * t, radius * pr, sr, sg, sb, ag, hard);
            }
        }
    }
    1
}
