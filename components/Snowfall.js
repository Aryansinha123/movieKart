export default function Snowfall() {
  // Stable values keep the server and client markup identical.
  const flakes = Array.from({ length: 36 }, (_, index) => {
    const size = 2 + (index * 7 % 4);
    const duration = 12 + (index * 11 % 15);
    return (
      <span
        key={index}
        className="holiday-snowflake"
        style={{
          "--snow-x": `${(index * 37 + 13) % 100}%`,
          "--snow-size": `${size}px`,
          "--snow-duration": `${duration}s`,
          "--snow-delay": `-${(index * 13 % duration) + 0.3}s`,
          "--snow-drift": `${(index % 2 === 0 ? 1 : -1) * (18 + index * 7 % 37)}px`,
          "--snow-opacity": 0.28 + (index % 5) * 0.11,
        }}
      />
    );
  });

  return (
    <div className="holiday-snowfall" aria-hidden="true" data-holiday-snowfall>
      {flakes}
    </div>
  );
}
