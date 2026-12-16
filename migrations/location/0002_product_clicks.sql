CREATE TABLE IF NOT EXISTS product_click_hourly (
  bucket_hour INTEGER NOT NULL CHECK (bucket_hour >= 0 AND bucket_hour % 3600 = 0),
  product TEXT NOT NULL CHECK (product IN ('doxiedrop','routewage','connectionloop','bai')),
  clicks INTEGER NOT NULL CHECK (clicks BETWEEN 1 AND 250),
  PRIMARY KEY (bucket_hour, product)
) WITHOUT ROWID;
