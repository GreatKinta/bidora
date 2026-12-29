# Kiểm thử Bidora

Khởi động Docker Desktop và chạy `Test.cmd` sau khi build. Các lệnh tương đương là

```sh
docker compose build chain
docker compose run --rm --no-deps app npm test
docker compose run --rm --no-deps app npm run check
```

- Bộ Hardhat kiểm tra luật phiên, ràng buộc vai trò, cam kết, mở giá, cọc, hủy, giao nhận và hoàn tiền ở lớp hợp đồng cơ sở.
- Bộ tích hợp tạo SQLite, Hardhat và hộp thư riêng trong thư mục tạm. Kiểm tra hợp đồng VNĐ, quyền ghi sổ, PIN, nạp rút, chống duyệt lặp, số dư, thanh toán không gửi tiền gốc của mạng, OTP, KYC, ảnh, sửa giá, đối soát, tranh chấp, phạt và khôi phục sau khởi động lại.
- Dùng [kịch bản trình duyệt](DEMO.md) để kiểm tra giao diện. Không dùng dữ liệu cá nhân hoặc chuyển khoản thật.

Để tái tạo bản phát lại ngoại tuyến từ PowerShell, chạy lệnh sau. Lệnh ghi lại tệp HTML trong thư mục docs.

```powershell
docker run --rm --network none -v "${PWD}/docs:/app/dist" bidora-local:3 node scripts/blockchain-demo.cjs
```
