import { Md, videoEmbed } from "@/lib/md";

export default function Material({ lesson }) {
  const v = videoEmbed(lesson.video_url);
  return (
    <>
      {lesson.goal && (
        <div className="goal">
          <b>Зачем это нужно:</b> {lesson.goal}
        </div>
      )}
      {v?.type === "iframe" && (
        <div className="video"><iframe src={v.src} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen /></div>
      )}
      {v?.type === "video" && (
        <div className="video"><video src={v.src} controls /></div>
      )}
      {v?.type === "link" && (
        <p><a className="btn secondary" href={v.src} target="_blank" rel="noopener">▶ Смотреть видео</a></p>
      )}
      <Md text={lesson.body} />
      {lesson.image_url && (
        <a href={lesson.image_url} target="_blank" rel="noopener">
          <img className="lesson-img" src={lesson.image_url} alt="Схема к уроку" />
        </a>
      )}
      {lesson.attachment_url && (
        <p><a href={lesson.attachment_url} target="_blank" rel="noopener">📎 Дополнительный материал</a></p>
      )}
    </>
  );
}

