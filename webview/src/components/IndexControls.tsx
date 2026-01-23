import { FC } from 'react';
import './IndexControls.css';

interface IndexControlsProps {
    onUpdate: () => void;
    onNew: () => void;
    onCancel: () => void;
    isIndexing: boolean;
}

export const IndexControls: FC<IndexControlsProps> = ({
    onUpdate,
    onNew,
    onCancel,
    isIndexing
}) => {
    return (
        <div className="index-controls">
            {isIndexing ? (
                <button className="control-button cancel" onClick={onCancel}>
                    Cancel
                </button>
            ) : (
                <>
                    <button className="control-button update" onClick={onUpdate}>
                        Update
                    </button>
                    <button className="control-button new" onClick={onNew}>
                        New
                    </button>
                </>
            )}
        </div>
    );
};
