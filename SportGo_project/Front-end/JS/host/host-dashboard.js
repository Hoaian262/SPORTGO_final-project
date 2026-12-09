
document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("bookingChart");
    const filter = document.getElementById("bookingChartFilter");

    if (!canvas || typeof Chart === "undefined") return;

    const chartData = {
        7: {
            labels: ["04/12", "05/12", "06/12", "07/12", "08/12", "09/12", "10/12"],
            values: [12, 18, 14, 25, 20, 28, 32]
        },
        30: {
            labels: ["Tuần 1", "Tuần 2", "Tuần 3", "Tuần 4"],
            values: [68, 82, 75, 124]
        }
    };

    const chart = new Chart(canvas, {
        type: "line",
        data: {
            labels: chartData[7].labels,
            datasets: [{
                label: "Lượt đặt sân",
                data: chartData[7].values,
                borderColor: "#1FAA63",
                backgroundColor: "rgba(31,170,99,.10)",
                fill: true,
                tension: .35,
                borderWidth: 3,
                pointRadius: 4,
                pointBackgroundColor: "#005B3B"
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: "#005B3B",
                    padding: 12,
                    displayColors: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { precision: 0 },
                    grid: { color: "#EDF2ED" }
                },
                x: {
                    grid: { display: false }
                }
            }
        }
    });

    filter.addEventListener("change", () => {
        const data = chartData[filter.value];

        chart.data.labels = data.labels;
        chart.data.datasets[0].data = data.values;
        chart.update();
    });
});
