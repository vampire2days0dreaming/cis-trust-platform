import React, { useState, useEffect } from 'react';

function TagInput({ initialValues = [], placeholder = '输入后按回车或逗号', onChange }) {
  const [tags, setTags] = useState(initialValues);
  const [inputValue, setInputValue] = useState('');

  useEffect(() => {
    setTags(initialValues);
  }, [initialValues]);

  const addTag = (value) => {
    const trimmed = value.trim();
    if (trimmed && !tags.includes(trimmed)) {
      const newTags = [...tags, trimmed];
      setTags(newTags);
      onChange?.(newTags);
    }
  };

  const removeTag = (tagToRemove) => {
    const newTags = tags.filter(t => t !== tagToRemove);
    setTags(newTags);
    onChange?.(newTags);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (inputValue.trim()) {
        addTag(inputValue);
        setInputValue('');
      }
    } else if (e.key === 'Backspace' && !inputValue && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  const handleBlur = () => {
    if (inputValue.trim()) {
      addTag(inputValue);
      setInputValue('');
    }
  };

  const handlePaste = (e) => {
    const text = e.clipboardData.getData('text');
    if (text) {
      e.preventDefault();
      const items = text.split(/[,，]/).map(s => s.trim()).filter(Boolean);
      items.forEach(item => addTag(item));
      setInputValue('');
    }
  };

  return (
    <div className="tag-input">
      {tags.map(tag => (
        <span key={tag} className="chip">
          {tag}
          <button
            type="button"
            className="chip-remove"
            onClick={() => removeTag(tag)}
            aria-label={`移除 ${tag}`}
          >
            ×
          </button>
        </span>
      ))}
      <input
        type="text"
        className="tag-input-editor"
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        onPaste={handlePaste}
        placeholder={tags.length === 0 ? placeholder : ''}
        autoComplete="off"
        spellCheck="false"
      />
    </div>
  );
}

export default TagInput;
