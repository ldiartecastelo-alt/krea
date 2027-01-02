use std::alloc::{alloc, dealloc, Layout};

#[no_mangle]
pub extern "C" fn k_alloc(len: usize) -> *mut u8 {
    unsafe { alloc(Layout::from_size_align(len.max(1), 4).unwrap()) }
}
#[no_mangle]
pub extern "C" fn k_free(ptr: *mut u8, len: usize) {
    unsafe { if !ptr.is_null() { dealloc(ptr, Layout::from_size_align(len.max(1), 4).unwrap()); } }
}
fn stamp(buf: &mut [u8], w: usize, h: usize, cx: f32, cy: f32, radius: f32, sr: f32, sg: f32, sb: f32, alpha: f32, hard: f32) {
    if radius <= 0.0 { return; }
    let x0 = ((cx - radius).floor() as i32).max(0) as usize;
    let y0 = ((cy - radius).floor() as i32).max(0) as usize;
    let x1 = ((cx + radius).ceil() as i32).min(w as i32 - 1).max(0) as usize;
    let y1 = ((cy + radius).ceil() as i32).min(h as i32 - 1).max(0) as usize;
    if x1 < x0 || y1 < y0 { return; }
    let soft = (1.0 - hard).max(0.0001) * radius;
    for y in y0..=y1 {
        for x in x0..=x1 {
            let dx = x as f32 + 0.5 - cx; let dy = y as f32 + 0.5 - cy;
            let dist = (dx * dx + dy * dy).sqrt();
            if dist > radius { continue; }
            let cover = if hard >= 0.999 { 1.0 } else { ((radius - dist) / soft).clamp(0.0, 1.0) };
            let sa = alpha * cover;
            if sa <= 0.0 { continue; }
            let o = (y * w + x) * 4;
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
pub extern "C" fn k_stamp_line(ptr: *mut u8, len: usize, w: usize, h: usize, x0: f32, y0: f32, x1: f32, y1: f32, radius: f32, color: u32, alpha: f32, hardness: f32, spacing: f32, p0: f32, p1: f32) -> i32 {
    if ptr.is_null() || len < w * h * 4 || w == 0 || h == 0 || radius <= 0.0 { return 0; }
    let buf = unsafe { std::slice::from_raw_parts_mut(ptr, len) };
    let sr = ((color >> 24) & 255) as f32; let sg = ((color >> 16) & 255) as f32; let sb = ((color >> 8) & 255) as f32;
    let dx = x1 - x0; let dy = y1 - y0; let dist = (dx * dx + dy * dy).sqrt();
    let step = (spacing * 2.0).max(0.5);
    let count = if dist < 0.001 { 0 } else { (dist / step).ceil() as i32 };
    let p0 = p0.clamp(0.02, 1.0); let p1 = p1.clamp(0.02, 1.0);
    if count <= 0 { stamp(buf, w, h, x0, y0, radius * p0, sr, sg, sb, alpha, hardness); }
    else { for i in 0..=count { let t = i as f32 / count as f32; let pr = p0 + (p1 - p0) * t; stamp(buf, w, h, x0 + dx * t, y0 + dy * t, radius * pr, sr, sg, sb, alpha, hardness); } }
    1
}
