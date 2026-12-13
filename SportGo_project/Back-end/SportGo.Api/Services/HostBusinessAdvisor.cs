using System.Globalization;
using SportGo.Api.Repositories;

namespace SportGo.Api.Services;

public sealed record HostBusinessAdvice(string Priority, string Title, string Evidence, string Action, string Link);

public static class HostBusinessAdvisor
{
    public static IReadOnlyList<HostBusinessAdvice> Analyze(HostBusinessSnapshot data)
    {
        var m = data.Metrics;
        var advice = new List<HostBusinessAdvice>();
        string Money(decimal value) => value.ToString("N0", CultureInfo.GetCultureInfo("vi-VN")) + " đ";
        if (m.Bookings == 0)
            advice.Add(new("info", "Chưa có đơn mới trong kỳ", "Không có đơn được tạo trong khoảng thời gian đã chọn.",
                "Chọn kỳ dài hơn và kiểm tra thông tin sân, khung giờ đang mở bán. Chưa đủ dữ liệu để kết luận nhu cầu giảm.", "venues.html"));
        else if (m.Bookings < 5 || m.SuccessfulPayments == 0)
            advice.Add(new("info", "Cần thêm dữ liệu để đánh giá kinh doanh", $"Kỳ này có {m.Bookings} đơn mới và {m.SuccessfulPayments} giao dịch thanh toán thành công.",
                "Kiểm tra luồng thanh toán và tích lũy thêm dữ liệu. Chưa đủ cơ sở để dự báo doanh thu hoặc khuyến nghị thay đổi giá.", "bookings.html"));
        if (m.PreviousCollectedAmount > 0 && m.CollectedAmount < m.PreviousCollectedAmount)
        {
            var decline = Math.Round((m.PreviousCollectedAmount - m.CollectedAmount) / m.PreviousCollectedAmount * 100, 1);
            advice.Add(new("attention", "Kiểm tra mức giảm thanh toán", $"Tiền thanh toán thành công giảm {decline.ToString("0.#", CultureInfo.GetCultureInfo("vi-VN"))}%: {Money(m.CollectedAmount)} so với {Money(m.PreviousCollectedAmount)} kỳ trước.",
                "Đối chiếu đơn đặt và giao dịch theo kỳ để tìm điểm thay đổi. Chưa đủ căn cứ xác định nguyên nhân hoặc lợi nhuận.", "bookings.html"));
        }
        if (m.Bookings >= 5 && m.CancelledBookings * 100m / m.Bookings >= 20)
            advice.Add(new("attention", "Rà soát các đơn bị hủy", $"{m.CancelledBookings}/{m.Bookings} đơn được tạo trong kỳ đang ở trạng thái đã hủy.",
                "Xem các đơn hủy, kiểm tra thông tin sân và quy trình xác nhận trước khi điều chỉnh chính sách.", "bookings.html"));
        var weak = data.Bands.Where(b => b.Total >= 10 && b.Booked * 100m / b.Total < 40)
            .OrderBy(b => b.Booked * 1m / b.Total).ThenByDescending(b => b.Total).FirstOrDefault();
        if (weak is not null)
            advice.Add(new("opportunity", $"Thử tăng sức hút khung {weak.Name}", $"{weak.Booked}/{weak.Total} khung giờ mở bán trong nhóm này có trạng thái đã đặt.",
                "Thử truyền thông hoặc ưu đãi giới hạn cho khung giờ này; kiểm tra chi phí trước và so sánh kết quả ở kỳ tiếp theo.", "schedules.html"));
        if (m.PendingBookings >= 3)
            advice.Add(new("attention", "Theo dõi các đơn chờ thanh toán", $"{m.PendingBookings} đơn được tạo trong kỳ hiện còn chờ thanh toán.",
                "Kiểm tra thời hạn giữ chỗ và giao dịch tương ứng; chỉ xác nhận thanh toán khi đã đối soát.", "bookings.html"));
        if (m.PreviousCollectedAmount > 0 && m.CollectedAmount >= m.PreviousCollectedAmount)
            advice.Add(new("positive", "Duy trì tín hiệu thanh toán tích cực", $"Đã ghi nhận {Money(m.CollectedAmount)} từ {m.SuccessfulPayments} giao dịch thành công; kỳ trước là {Money(m.PreviousCollectedAmount)}.",
                "Theo dõi địa điểm đóng góp nhiều nhất và chất lượng phục vụ; chưa nên suy ra mức tăng lợi nhuận khi chưa có dữ liệu chi phí.", "venues.html"));
        if (advice.Count == 0)
            advice.Add(new("info", "Thu thập thêm dữ liệu trước khi điều chỉnh", $"Kỳ này có {m.Bookings} đơn mới và {m.SuccessfulPayments} giao dịch thanh toán thành công.",
                "Theo dõi thêm ít nhất một kỳ tương đương. Hiện chưa có đủ tín hiệu để đề xuất đổi giá hoặc mở rộng hoạt động.", "bookings.html"));
        return advice.Take(4).ToArray();
    }
}
