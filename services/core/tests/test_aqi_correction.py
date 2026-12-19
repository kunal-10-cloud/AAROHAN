import math

from aarohan_core.aqi_correction import correct, features, load_model

# Identity in log space: coefficient 1 on log1p(pm25), zero elsewhere.
IDENTITY = {"intercept": 0.0, "coef": [1.0, 0, 0, 0, 0, 0, 0], "mean": [0.0] * 7, "scale": [1.0] * 7}


def test_identity_model_returns_input():
    assert correct(150.0, 5, 80, 10, 300, 6, model=IDENTITY) == 150.0


def test_missing_input_gives_none():
    assert correct(None, 5, 80, 10, 300, 6) is None
    assert correct(150.0, 5, 80, 10, None, 6) is None


def test_shipped_model_matches_feature_layout_and_is_sane():
    m = load_model()
    assert len(m["coef"]) == len(m["mean"]) == len(m["scale"]) == len(features(1, 1, 1, 1, 1, 0)) == len(m["features"])
    out = correct(200.0, 4, 85, 9, 150, 2)
    assert out is not None and math.isfinite(out) and 0 <= out < 2000
