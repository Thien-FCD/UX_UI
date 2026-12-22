WEB DASHBOARD ROBOT GIAM SAT MOI TRUONG CHAN NUOI

Cac file:
- index.html: cau truc cac trang.
- style.css: giao dien toi/sang, responsive.
- js/config.js: broker, topic, thong so khop firmware.
- js/ui.js: thong bao, nhat ky, trang thai.
- js/control.js: dieu khien robot.
- js/sensors.js: du lieu va bieu do cam bien.
- js/alerts.js: nguong va canh bao (nguoi dung tu nhap).
- js/analytics.js: loc, thong ke, xuat CSV.
- js/pad.js: bo nut dieu khien noi, keo tha va tuy chinh.
- js/mqtt.js: ket noi MQTT.
- js/app.js: dieu huong va giao dien sang/toi.

Giao dien can Internet de tai font Be Vietnam Pro va MQTT.js.

CAI DAT / CHAY
1. Giai nen ROBOT_CHAN_NUOI_WEB.zip.
2. Mo thu muc bang Visual Studio Code.
3. Cai extension Live Server.
4. Chuot phai index.html -> Open with Live Server.
5. Dam bao may tinh co Internet; ESP32 robot da ket noi Wi-Fi va MQTT.
6. Cho trang thai "DA KET NOI MQTT".

CAU HINH DOI CHIEU VOI ESP32_Xe_2.ino
Broker TCP cho ESP32: broker.emqx.io:1883
Broker WebSocket cho web: ws://broker.emqx.io:8083/mqtt

Topic:
- esp32/control: F tien, B lui, L trai, R phai, S dung.
- esp32/speed: so nguyen 0..255.
- esp32/sensor/mq136: H2S PPM (payload so).
- esp32/sensor/mq137: NH3 PPM (payload so).

DOI CHIEU VOI ESP32_Tram.ino VA TAI LIEU HUONG DAN
- Tram thu LoRa nhan chuoi MQ136:<gia_tri>,MQ137:<gia_tri>.
- Tram hien thi pin va hai gia tri MQ tren LCD.
- Sketch tram hien chua ket noi Wi-Fi/MQTT va chua publish dien ap pin/trang thai LoRa.
  Vi vay website hien tai khong the hien thi cac du lieu tram thu.
- Tai lieu huong dan ghi thoi gian hoat dong va canh bao pin; hay doi chieu lai thong so pin thuc te va nguong trong firmware truoc khi dua len giao dien.

CAN LUU Y
1. Trong ESP32_Xe_2.ino, MQ136_PIN va MQ137_PIN deu gan GPIO34; ham readSensors() doc ADC GPIO34 mot lan roi tinh ca hai gia tri. Hai gia tri khong phai hai phep do doc lap. Can tach sang hai chan ADC rieng, dau noi phu hop va sua firmware neu muon do rieng tung cam bien.
2. Website gui STOP khi tha nut va khi tab mat focus, nhung neu mat mang thi goi STOP co the khong toi duoc ESP32. Nen them watchdog tren ESP32: neu qua thoi gian khong nhan duoc lenh dieu khien thi stopMotor().
3. Broker EMQX cong cong khong co bao ve rieng cho cac topic nay. Khong su dung topic mac dinh de van hanh robot o moi truong cong khai. Nen dung broker co xac thuc va topic rieng kho doan.
4. Khong dua mat khau Wi-Fi vao website. Mat khau Wi-Fi dang duoc ghi trong file firmware da gui; nen thay doi neu day la thong tin mang dang su dung.
5. MQTT.js va Google Fonts can Internet de tai. Neu mo trang bang HTTPS, can doi MQTT_URL sang WebSocket TLS cua broker (neu broker cung cap).
