//! Descriptive statistics for unevenly spaced source series in the data explorer.
use std::cell::RefCell;
const LIMIT: usize = 128;
thread_local! {
    static OBSERVATIONS: RefCell<[[f64; 2];LIMIT]> = const { RefCell::new([[0.; 2];LIMIT]) };
    static SUMMARY: RefCell<[f64; 7]> = const { RefCell::new([0.; 7]) };
}

pub fn summarize(rows: &[[f64; 2]]) -> Option<[f64; 7]> {
    if rows.len() < 2
        || !rows.windows(2).all(|w| w[0][0] < w[1][0])
        || !rows.iter().flatten().all(|x| x.is_finite())
    {
        return None;
    }
    let [x0, start] = rows[0];
    let [x1, end] = rows[rows.len() - 1];
    let growth = if start > 0. && end > 0. {
        100. * ((end / start).powf(1. / (x1 - x0)) - 1.)
    } else {
        f64::NAN
    };
    let (mut min, mut max) = (0, 0);
    let mut sum = 0.;
    for (idx, &[_, y]) in rows.iter().enumerate() {
        if y < rows[min][1] {
            min = idx;
        }
        if y > rows[max][1] {
            max = idx;
        }
        sum += y;
    }
    Some([
        start,
        end,
        end - start,
        growth,
        min as f64,
        max as f64,
        sum / rows.len() as f64,
    ])
}

#[no_mangle]
pub extern "C" fn observations() -> *mut f64 {
    OBSERVATIONS.with(|buf| buf.borrow_mut().as_mut_ptr().cast())
}

#[no_mangle]
pub extern "C" fn describe(n: usize) -> *const f64 {
    if n > LIMIT {
        return std::ptr::null();
    }
    OBSERVATIONS.with(|buf| match summarize(&buf.borrow()[..n]) {
        None => std::ptr::null(),
        Some(stats) => SUMMARY.with(|s| {
            *s.borrow_mut() = stats;
            s.borrow().as_ptr()
        }),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn elapsed_years_not_record_count() {
        let [start, end, delta, cagr, min, max, mean] =
            summarize(&[[2019., 100.], [2021., 90.], [2022., 133.1]]).unwrap();
        assert_eq!([start, end, min, max], [100., 133.1, 1., 2.]);
        assert!(
            (delta - 33.1).abs() < 1e-10
                && (cagr - 10.).abs() < 1e-10
                && (mean - 107.7).abs() < 1e-10
        );
        assert!(summarize(&[[2022., 1.], [2022., 100.]]).is_none());
        assert!(summarize(&[[2019., 0.], [2021., 2.]]).unwrap()[3].is_nan());
    }
}
