@echo off
rem Starts the Smart Bin background processes in their own minimized windows:
rem   - MQTT collector (saves sensor data from the Pi)
rem   - Reverb (live updates to the browser)
rem   - Scheduler (alert checks every minute, daily report, data retention)
rem A copy of this file in the Windows Startup folder runs it at every login.
rem Close a window to stop that process.

set "APP=H:\Laravel Projects\carelink-api"
set "PHP=C:\xampp\php\php.exe"

cd /d "%APP%"

start "Smart Bin collector" /min "%PHP%" artisan smart_bin:mqtt-listen
start "Smart Bin live updates" /min "%PHP%" artisan reverb:start
start "Smart Bin scheduler" /min "%PHP%" artisan schedule:work
