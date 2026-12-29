/* Text for the "How it was checked" section of the method panel. */
window.SUN_VALIDATION = {
  html:
    '<ul>' +
    '<li><b>Midday UV estimate vs. NASA hourly UV.</b> 12 cities from Anchorage to Nairobi, every day of 2019: no overall bias, mean error 0.23 UV index points, 98.5% of days on the right side of the threshold, yearly vitamin D day counts within 7 days at every city.</li>' +
    '<li><b>Vitamin D winter vs. published research.</b> The map gives Boston a vitamin D winter of November to February. Webb, Kline and Holick (1988) measured the same four months there with skin samples exposed to sunlight.</li>' +
    '<li><b>Record stability.</b> Year-by-year totals were compared region by region. The continental United States and Australia hold steady across the 25 years. The Indian Ocean, Madagascar, the tropical Atlantic and the Amazon show step changes of 20 to 40 days when satellites were replaced, and those cells carry a warning in the click panel.</li>' +
    '<li><b>Coldest and hottest day vs. NOAA\'s maps.</b> NOAA reports that places west of the Continental Divide usually reach their coldest day in December and most of the East in January. This map gives December 21 to 31 for Los Angeles, Seattle, Tucson, Phoenix, Denver and Salt Lake City, and January 21 to 30 for Minneapolis, Atlanta, Chicago, Boston and New York. NOAA also notes June peaks in Arizona, New Mexico and Texas ahead of the monsoon; this map gives June 26 for the Tucson cell and June 22 for El Paso. Two published station dates were compared: Central Park, January 24 (this map: January 30) and Milwaukee, January 23 (this map: January 29). The smoothing was also varied (2 to 6 harmonics and 15- and 31-day running means), which moved dates by up to two weeks, so the dates are soft.</li>' +
    '<li><b>Arithmetic.</b> Clear, partly cloudy and cloudy days add up to the days with daylight in every cell, and monthly values add up to the yearly ones.</li>' +
    '</ul>' +
    '<p><b>Not yet checked:</b> a station-by-station comparison with NOAA\'s published counts of clear, partly cloudy and cloudy days for U.S. airports (Comparative Climatic Data). Until that is done, read a city\'s number as a guide for comparing places, not as a count that is exact to the day.</p>',
  source: 'Webb, A. R., Kline, L. and Holick, M. F. (1988). Influence of season and latitude on the cutaneous synthesis of vitamin D3. <i>Journal of Clinical Endocrinology &amp; Metabolism</i> 67(2), 373 to 378.'
};
