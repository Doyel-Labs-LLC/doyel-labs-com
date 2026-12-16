CREATE TABLE IF NOT EXISTS product_click_places_hourly (
  bucket_hour INTEGER NOT NULL CHECK (bucket_hour >= 0 AND bucket_hour % 3600 = 0),
  product TEXT NOT NULL CHECK (product IN ('doxiedrop','routewage','connectionloop','bai')),
  country TEXT NOT NULL CHECK (length(country) BETWEEN 1 AND 2),
  region TEXT NOT NULL CHECK (length(region) BETWEEN 1 AND 100),
  city TEXT NOT NULL CHECK (length(city) BETWEEN 1 AND 100),
  clicks INTEGER NOT NULL CHECK (clicks BETWEEN 1 AND 250),
  PRIMARY KEY (bucket_hour, product, country, region, city)
) WITHOUT ROWID;
