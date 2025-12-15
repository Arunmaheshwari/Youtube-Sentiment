// AIzaSyBhWoxlNakyqgP_WPsHQnoqXLybjLJXVXU
document.addEventListener("DOMContentLoaded", async () => {
  const API_KEY = 'AIzaSyBhWoxlNakyqgP_WPsHQnoqXLybjLJXVXU';
  const API_URL = 'http://127.0.0.1:5005/';
  const outputDiv = document.getElementById("output");
  const loader = document.getElementById("loader");

  loader.style.display = "block";

  chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
    const url = tabs[0].url;
    const videoId = extractVideoId(url);

    if (!videoId) {
      loader.style.display = "none";
      outputDiv.innerHTML = `<p>This is not a valid YouTube URL.</p>`;
      return;
    }

    outputDiv.innerHTML = `<div class="section-title">Fetching comments for Video ID: ${videoId}</div>`;
    const comments = await fetchComments(videoId);

    if (comments.length === 0) {
      loader.style.display = "none";
      outputDiv.innerHTML += "<p>No comments found.</p>";
      return;
    }

    const predictions = await getSentimentPredictions(comments);
    loader.style.display = "none";

    if (!predictions) {
      outputDiv.innerHTML += "<p>Error fetching sentiment predictions.</p>";
      return;
    }

    displayMetrics(outputDiv, comments, predictions);
    displayCharts(outputDiv, comments, predictions);
    displayTopComments(outputDiv, predictions);
  });

  function extractVideoId(url) {
    const match = url.match(/^https:\/\/(?:www\.)?youtube\.com\/watch\?v=([\w-]{11})/);
    return match ? match[1] : null;
  }

  async function fetchComments(videoId) {
    let comments = [], pageToken = "";
    try {
      while (comments.length < 500) {
        const res = await fetch(`https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${videoId}&maxResults=100&pageToken=${pageToken}&key=${API_KEY}`);
        const data = await res.json();
        if (!data.items) break;
        data.items.forEach(item => {
          const snippet = item.snippet.topLevelComment.snippet;
          comments.push({
            text: snippet.textOriginal,
            timestamp: snippet.publishedAt,
            authorId: snippet.authorChannelId?.value || 'Unknown'
          });
        });
        pageToken = data.nextPageToken;
        if (!pageToken) break;
      }
    } catch (e) {
      console.error("Fetch comments error:", e);
    }
    return comments;
  }

  async function getSentimentPredictions(comments) {
    try {
      const res = await fetch(`${API_URL}/predict_with_timestamps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comments })
      });
      return res.ok ? await res.json() : null;
    } catch (e) {
      console.error("Sentiment API error:", e);
      return null;
    }
  }

  function displayMetrics(container, comments, predictions) {
    const totalComments = comments.length;
    const uniqueCommenters = new Set(comments.map(c => c.authorId)).size;
    const totalWords = comments.reduce((sum, c) => sum + c.text.split(/\s+/).length, 0);
    const avgWordLength = (totalWords / totalComments).toFixed(2);
    const avgSentimentScore = (predictions.reduce((sum, p) => sum + parseInt(p.sentiment), 0) / totalComments).toFixed(2);
    const normalizedSentiment = (((parseFloat(avgSentimentScore) + 1) / 2) * 10).toFixed(2);

    container.innerHTML += `
      <div class="section">
        <div class="section-title">Comment Analysis Summary</div>
        <div class="metrics-container">
          <div class="metric">Total Comments: ${totalComments}</div>
          <div class="metric">Unique Commenters: ${uniqueCommenters}</div>
          <div class="metric">Avg Comment Length: ${avgWordLength} words</div>
          <div class="metric">Avg Sentiment Score: ${normalizedSentiment}/10</div>
        </div>
      </div>
    `;
  }

  async function displayCharts(container, comments, predictions) {
    const sentimentCounts = { "1": 0, "0": 0, "-1": 0 };
    const sentimentData = predictions.map(p => {
      sentimentCounts[p.sentiment]++;
      return { sentiment: parseInt(p.sentiment), timestamp: p.timestamp };
    });

    container.innerHTML += `<div class="section"><div class="section-title">Sentiment Distribution</div><div id="chart-container"></div></div>`;
    await fetchAndDisplayImage(`${API_URL}/generate_chart`, { sentiment_counts: sentimentCounts }, 'chart-container');

    container.innerHTML += `<div class="section"><div class="section-title">Sentiment Trend Over Time</div><div id="trend-graph-container"></div></div>`;
    await fetchAndDisplayImage(`${API_URL}/generate_trend_graph`, { sentiment_data: sentimentData }, 'trend-graph-container');

    container.innerHTML += `<div class="section"><div class="section-title">Comment Wordcloud</div><div id="wordcloud-container"></div></div>`;
    await fetchAndDisplayImage(`${API_URL}/generate_wordcloud`, { comments: comments.map(c => c.text) }, 'wordcloud-container');
  }

  async function fetchAndDisplayImage(url, payload, containerId) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("Failed to fetch image");
      const blob = await res.blob();
      const img = document.createElement('img');
      img.src = URL.createObjectURL(blob);
      document.getElementById(containerId).appendChild(img);
    } catch (e) {
      console.error(`Error fetching image for ${containerId}:`, e);
      document.getElementById(containerId).innerHTML = "<p>Failed to load image</p>";
    }
  }

  function displayTopComments(container, predictions) {
    container.innerHTML += `
      <div class="section">
        <div class="section-title">Top 25 Comments</div>
        <div class="filter-buttons">
          <button data-filter="all" class="active">All</button>
          <button data-filter="1">😊 Positive</button>
          <button data-filter="0">😐 Neutral</button>
          <button data-filter="-1">😡 Negative</button>
        </div>
        <ul class="comment-list" id="comments-list"></ul>
      </div>
    `;

    const list = document.getElementById("comments-list");

    function render(filter) {
      list.innerHTML = "";
      predictions
        .filter(p => filter === "all" || p.sentiment == filter)
        .slice(0, 25)
        .forEach((p, i) => {
          let emoji = p.sentiment == "1" ? "😊" : p.sentiment == "0" ? "😐" : "😡";
          const li = document.createElement("li");
          li.classList.add("comment-item");
          li.innerHTML = `<span>${i+1}. ${p.comment}</span><br><span class="comment-sentiment">Sentiment: ${emoji}</span>`;
          list.appendChild(li);
        });
    }

    render("all");

    document.querySelectorAll(".filter-buttons button").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".filter-buttons button").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        render(btn.dataset.filter);
      });
    });
  }
});
