import React, { useEffect, useState } from 'react'
import './NewCollections.css'
import Item from '../Item/Item'
import local_new_collections from '../Assets/new_collections'
import { API_BASE_URL } from '../../config'

const NewCollections = () => {

const [new_collections,setNew_collection] = useState(local_new_collections);

useEffect(()=>{
  fetch(`${API_BASE_URL}/newcollection`)
  .then((response)=>{
    if (!response.ok) throw new Error('Failed to load new collections');
    return response.json();
  })
  .then((data)=>{
    if (Array.isArray(data) && data.length > 0) {
      setNew_collection(data);
    }
  })
  .catch(()=>setNew_collection(local_new_collections));
},[])

  return (
    <div className='new-Collections'> 
      <h1>NEW COLLECTIONS</h1>
      <hr/>
      <div className="collections">
        {new_collections.map((item,i)=>{
          return(<Item key={i} id={item.id} name={item.name} image={item.image} new_price={item.new_price} old_price={item.old_price}/>
        );
        })}
      </div>
    </div>
  )
}

export default NewCollections;
