# Open-Meteo

Uses: openapi:https://raw.githubusercontent.com/open-meteo/open-meteo/main/openapi/forecast.yml

Given latitude and longitude, answer tomorrow’s forecast in the place’s
own time zone. Give the date, high and low in degrees Celsius, the day’s
maximum hourly precipitation probability in percent and one word for the sky.

Use the daily weather code to choose that word. Codes 0 and 1 mean clear.
Codes 2, 3, 45 and 48 mean cloudy. Codes 71, 73, 75, 77, 85 and 86 mean snow.
Codes 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97 and 99
mean rain. Report an error for any other code or an incomplete forecast.

## License

Copyright: 2026 Cernanto

License: Apache-2.0
