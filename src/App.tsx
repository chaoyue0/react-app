import React from 'react';
import './App.css';
import BackgroundRemover from "./components/imageEditor/BackgroundRemover";

function App() {
    const handleImageProcessed = (resultUrl: string) => {
        console.log('图片处理完成:', resultUrl);
    };

    return (
        <div>
            <BackgroundRemover
                onImageProcessed={handleImageProcessed}
                defaultBgColor="#3498db"
                maxSize={10}
            />
        </div>
    );
}

export default App;
